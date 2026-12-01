INSERT INTO public.modules(key,name,category) VALUES ('animals','Animais e tutores','additional') ON CONFLICT DO NOTHING;
CREATE TABLE public.animals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), branch_id uuid NOT NULL, client_id uuid NOT NULL, name text NOT NULL CHECK(length(trim(name))>0), species text NOT NULL CHECK(length(trim(species))>0), breed text NOT NULL DEFAULT '', sex text NOT NULL DEFAULT 'unknown' CHECK(sex IN ('female','male','unknown')), birth_date date, approximate_age text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,id), FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id), FOREIGN KEY(tenant_id,client_id) REFERENCES public.clients(tenant_id,id));
GRANT SELECT,INSERT,UPDATE ON public.animals TO authenticated; GRANT ALL ON public.animals TO service_role;
ALTER TABLE public.animals ENABLE ROW LEVEL SECURITY;
CREATE POLICY animals_read ON public.animals FOR SELECT TO authenticated USING(public.can_access(tenant_id,'animals','read',branch_id));
CREATE POLICY animals_create ON public.animals FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'animals','write',branch_id));
CREATE POLICY animals_update ON public.animals FOR UPDATE TO authenticated USING(public.can_access(tenant_id,'animals','write',branch_id)) WITH CHECK(public.can_access(tenant_id,'animals','write',branch_id));
CREATE POLICY branches_animals_read ON public.branches FOR SELECT TO authenticated USING(public.can_access(tenant_id,'animals','read',id));
CREATE INDEX animals_tenant_client ON public.animals(tenant_id,client_id); CREATE INDEX animals_tenant_branch ON public.animals(tenant_id,branch_id);
CREATE TRIGGER audit_animals AFTER INSERT OR UPDATE ON public.animals FOR EACH ROW EXECUTE FUNCTION public.audit_change();
ALTER TABLE public.appointments ADD COLUMN animal_id uuid, ADD CONSTRAINT appointments_animal FOREIGN KEY(tenant_id,animal_id) REFERENCES public.animals(tenant_id,id);
CREATE INDEX appointments_animal ON public.appointments(tenant_id,animal_id) WHERE animal_id IS NOT NULL;
CREATE FUNCTION public.validate_appointment_animal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NEW.animal_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.animals a WHERE a.tenant_id=NEW.tenant_id AND a.id=NEW.animal_id AND a.client_id=NEW.client_id AND a.branch_id=NEW.branch_id) THEN RAISE EXCEPTION 'O animal não pertence ao tutor nesta unidade'; END IF;
RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.validate_appointment_animal() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_appointment_animal BEFORE INSERT OR UPDATE OF animal_id,client_id,branch_id ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.validate_appointment_animal();
CREATE OR REPLACE FUNCTION public.agenda_resources(t uuid,b uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NOT public.can_access(t,'agenda','read',b) THEN RAISE EXCEPTION 'Agenda não autorizada'; END IF;
RETURN jsonb_build_object('professionals',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'default_room',p.default_room) ORDER BY p.name),'[]'::jsonb) FROM public.professionals p WHERE p.tenant_id=t AND p.active AND (p.branch_id=b OR EXISTS(SELECT 1 FROM public.professional_schedules s WHERE s.tenant_id=t AND s.professional_id=p.id AND s.branch_id=b))), 'services',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'duration_minutes',s.duration_minutes,'price',s.price) ORDER BY s.name),'[]'::jsonb) FROM public.services s WHERE s.tenant_id=t AND s.branch_id=b AND s.active),'clients',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'phone',c.phone) ORDER BY c.name),'[]'::jsonb) FROM public.clients c WHERE c.tenant_id=t AND NOT c.archived AND (c.branch_id IS NULL OR c.branch_id=b) AND public.can_access(t,'clients','read',c.branch_id)),'animals',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'species',a.species,'client_id',a.client_id) ORDER BY a.name),'[]'::jsonb) FROM public.animals a WHERE a.tenant_id=t AND a.active AND a.branch_id=b AND public.can_access(t,'animals','read',b)),'schedules',(SELECT coalesce(jsonb_agg(jsonb_build_object('professional_id',s.professional_id,'weekday',s.weekday,'starts_at',s.starts_at,'ends_at',s.ends_at)),'[]'::jsonb) FROM public.professional_schedules s WHERE s.tenant_id=t AND s.branch_id=b)); END $$;
CREATE OR REPLACE FUNCTION public.schedule_recurrence(t uuid, base jsonb, frequency text, starts timestamp[], dry_run boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE results jsonb := '[]'::jsonb; s timestamp; i int := 0; sid uuid; b uuid := (base->>'branch_id')::uuid;
BEGIN
IF coalesce(array_length(starts,1),0) NOT BETWEEN 2 AND 52 OR frequency NOT IN ('weekly','biweekly','monthly') THEN RAISE EXCEPTION 'Recorrência inválida'; END IF;
IF NOT public.can_access(t,'agenda','write',b) OR NOT EXISTS(SELECT 1 FROM public.tenant_modules WHERE tenant_id=t AND module_key='recurrence' AND enabled) THEN RAISE EXCEPTION 'Recorrência não autorizada'; END IF;
IF NOT dry_run THEN INSERT INTO public.appointment_series(tenant_id,branch_id,frequency,sessions,created_by) VALUES(t,b,frequency,array_length(starts,1),auth.uid()) RETURNING id INTO sid; END IF;
FOREACH s IN ARRAY starts LOOP
  i := i+1;
  BEGIN
    INSERT INTO public.appointments(tenant_id,branch_id,client_id,professional_id,service_id,room,starts_at,ends_at,duration_minutes,notes,series_id,series_index,animal_id)
    VALUES(t,b,(base->>'client_id')::uuid,(base->>'professional_id')::uuid,(base->>'service_id')::uuid,coalesce(base->>'room',''),s,s,1,coalesce(base->>'notes',''),sid,i,nullif(base->>'animal_id','')::uuid);
    IF dry_run THEN RAISE EXCEPTION USING ERRCODE='P0099', MESSAGE='dry'; END IF;
    results := results || jsonb_build_object('starts_at',s,'ok',true);
  EXCEPTION
    WHEN SQLSTATE 'P0099' THEN results := results || jsonb_build_object('starts_at',s,'ok',true);
    WHEN exclusion_violation THEN IF NOT dry_run THEN RAISE; END IF; results := results || jsonb_build_object('starts_at',s,'ok',false,'reason','conflict');
    WHEN OTHERS THEN IF NOT dry_run THEN RAISE; END IF; results := results || jsonb_build_object('starts_at',s,'ok',false,'reason',SQLERRM);
  END;
END LOOP;
RETURN jsonb_build_object('series_id',sid,'results',results);
END $$;