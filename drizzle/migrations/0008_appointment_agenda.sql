CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
ALTER TABLE public.clients ADD CONSTRAINT clients_tenant_identity UNIQUE(tenant_id,id);
CREATE TABLE public.branch_weekly_hours(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,branch_id uuid NOT NULL,weekday integer NOT NULL CHECK(weekday BETWEEN 0 AND 6),starts_at time NOT NULL,ends_at time NOT NULL CHECK(ends_at>starts_at),FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id),UNIQUE(tenant_id,branch_id,weekday,starts_at));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.branch_weekly_hours TO authenticated; GRANT ALL ON public.branch_weekly_hours TO service_role;
ALTER TABLE public.branch_weekly_hours ENABLE ROW LEVEL SECURITY;
CREATE POLICY hours_read ON public.branch_weekly_hours FOR SELECT TO authenticated USING(public.can_access(tenant_id,'agenda','read',branch_id) OR public.can_access(tenant_id,'branches','read',branch_id));
CREATE POLICY hours_write ON public.branch_weekly_hours FOR ALL TO authenticated USING(public.can_access(tenant_id,'branches','write',branch_id)) WITH CHECK(public.can_access(tenant_id,'branches','write',branch_id));
CREATE TABLE public.appointments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),branch_id uuid NOT NULL,client_id uuid NOT NULL,professional_id uuid NOT NULL,service_id uuid NOT NULL,room text NOT NULL DEFAULT '',starts_at timestamp NOT NULL,ends_at timestamp NOT NULL,duration_minutes integer NOT NULL CHECK(duration_minutes>0),price numeric(12,2) NOT NULL DEFAULT 0 CHECK(price>=0),client_name text NOT NULL DEFAULT '',professional_name text NOT NULL DEFAULT '',service_name text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'booked' CHECK(status IN ('booked','confirmed','arrived','in_progress','completed','cancelled','no_show')),notes text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),CHECK(ends_at>starts_at),FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id),FOREIGN KEY(tenant_id,client_id) REFERENCES public.clients(tenant_id,id),FOREIGN KEY(tenant_id,professional_id) REFERENCES public.professionals(tenant_id,id),FOREIGN KEY(tenant_id,service_id) REFERENCES public.services(tenant_id,id));
GRANT SELECT,INSERT,UPDATE ON public.appointments TO authenticated; GRANT ALL ON public.appointments TO service_role;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
CREATE POLICY appointments_read ON public.appointments FOR SELECT TO authenticated USING(public.can_access(tenant_id,'agenda','read',branch_id));
CREATE POLICY appointments_create ON public.appointments FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'agenda','write',branch_id));
CREATE POLICY appointments_update ON public.appointments FOR UPDATE TO authenticated USING(public.can_access(tenant_id,'agenda','write',branch_id)) WITH CHECK(public.can_access(tenant_id,'agenda','write',branch_id));
SET search_path=public,extensions;
ALTER TABLE public.appointments ADD CONSTRAINT appointment_professional_conflict EXCLUDE USING gist(tenant_id WITH =,professional_id WITH =,tsrange(starts_at,ends_at,'[)') WITH &&) WHERE(status NOT IN ('cancelled','no_show'));
ALTER TABLE public.appointments ADD CONSTRAINT appointment_room_conflict EXCLUDE USING gist(tenant_id WITH =,branch_id WITH =,room WITH =,tsrange(starts_at,ends_at,'[)') WITH &&) WHERE(room<>'' AND status NOT IN ('cancelled','no_show'));
RESET search_path;
CREATE FUNCTION public.validate_appointment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE svc public.services; person public.professionals; customer public.clients; changed boolean; BEGIN
IF TG_OP='UPDATE' AND NEW.tenant_id<>OLD.tenant_id THEN RAISE EXCEPTION 'Empresa não pode ser alterada'; END IF;
changed:=TG_OP='INSERT'; IF TG_OP='UPDATE' THEN changed:=(NEW.branch_id,NEW.client_id,NEW.professional_id,NEW.service_id,NEW.starts_at) IS DISTINCT FROM (OLD.branch_id,OLD.client_id,OLD.professional_id,OLD.service_id,OLD.starts_at); END IF;
NEW.room:=lower(trim(NEW.room)); NEW.updated_at:=now();
IF changed THEN
SELECT * INTO svc FROM public.services WHERE tenant_id=NEW.tenant_id AND id=NEW.service_id AND branch_id=NEW.branch_id AND active;
SELECT * INTO person FROM public.professionals WHERE tenant_id=NEW.tenant_id AND id=NEW.professional_id AND active;
SELECT * INTO customer FROM public.clients WHERE tenant_id=NEW.tenant_id AND id=NEW.client_id AND NOT archived AND (branch_id IS NULL OR branch_id=NEW.branch_id);
IF svc.id IS NULL OR person.id IS NULL OR customer.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.branches WHERE tenant_id=NEW.tenant_id AND id=NEW.branch_id AND active) THEN RAISE EXCEPTION 'Confira cliente, serviço, profissional e unidade ativos'; END IF;
IF auth.uid() IS NOT NULL AND NOT public.can_access(NEW.tenant_id,'clients','read',customer.branch_id) THEN RAISE EXCEPTION 'Cliente não autorizado'; END IF;
NEW.duration_minutes:=svc.duration_minutes; NEW.price:=svc.price; NEW.client_name:=customer.name; NEW.professional_name:=person.name; NEW.service_name:=svc.name;
ELSE NEW.duration_minutes:=OLD.duration_minutes; NEW.price:=OLD.price; NEW.client_name:=OLD.client_name; NEW.professional_name:=OLD.professional_name; NEW.service_name:=OLD.service_name; END IF;
NEW.ends_at:=NEW.starts_at+make_interval(mins=>NEW.duration_minutes);
IF NEW.status NOT IN ('cancelled','no_show') AND (changed OR TG_OP='UPDATE' AND OLD.status IN ('cancelled','no_show')) THEN
IF NEW.starts_at::date<>NEW.ends_at::date OR NOT EXISTS(SELECT 1 FROM public.professional_schedules s WHERE s.tenant_id=NEW.tenant_id AND s.professional_id=NEW.professional_id AND s.branch_id=NEW.branch_id AND s.weekday=extract(dow FROM NEW.starts_at)::int AND NEW.starts_at::time>=s.starts_at AND NEW.ends_at::time<=s.ends_at) THEN RAISE EXCEPTION 'Fora do horário de atendimento do profissional'; END IF;
IF EXISTS(SELECT 1 FROM public.branch_weekly_hours WHERE tenant_id=NEW.tenant_id AND branch_id=NEW.branch_id) AND NOT EXISTS(SELECT 1 FROM public.branch_weekly_hours h WHERE h.tenant_id=NEW.tenant_id AND h.branch_id=NEW.branch_id AND h.weekday=extract(dow FROM NEW.starts_at)::int AND NEW.starts_at::time>=h.starts_at AND NEW.ends_at::time<=h.ends_at) THEN RAISE EXCEPTION 'Fora do horário de funcionamento da unidade'; END IF;
END IF;
RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.validate_appointment() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_appointment BEFORE INSERT OR UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.validate_appointment();
CREATE TRIGGER audit_appointments AFTER INSERT OR UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.audit_change();
CREATE TRIGGER audit_branch_hours AFTER INSERT OR UPDATE OR DELETE ON public.branch_weekly_hours FOR EACH ROW EXECUTE FUNCTION public.audit_change();
CREATE INDEX appointments_tenant_date ON public.appointments(tenant_id,starts_at);
CREATE POLICY branches_agenda_read ON public.branches FOR SELECT TO authenticated USING(public.can_access(tenant_id,'agenda','read',id));
CREATE FUNCTION public.agenda_resources(t uuid,b uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NOT public.can_access(t,'agenda','read',b) THEN RAISE EXCEPTION 'Agenda não autorizada'; END IF;
RETURN jsonb_build_object('professionals',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'default_room',p.default_room) ORDER BY p.name),'[]'::jsonb) FROM public.professionals p WHERE p.tenant_id=t AND p.active AND (p.branch_id=b OR EXISTS(SELECT 1 FROM public.professional_schedules s WHERE s.tenant_id=t AND s.professional_id=p.id AND s.branch_id=b))), 'services',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'duration_minutes',s.duration_minutes,'price',s.price) ORDER BY s.name),'[]'::jsonb) FROM public.services s WHERE s.tenant_id=t AND s.branch_id=b AND s.active),'clients',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'phone',c.phone) ORDER BY c.name),'[]'::jsonb) FROM public.clients c WHERE c.tenant_id=t AND NOT c.archived AND (c.branch_id IS NULL OR c.branch_id=b) AND public.can_access(t,'clients','read',c.branch_id)),'schedules',(SELECT coalesce(jsonb_agg(jsonb_build_object('professional_id',s.professional_id,'weekday',s.weekday,'starts_at',s.starts_at,'ends_at',s.ends_at)),'[]'::jsonb) FROM public.professional_schedules s WHERE s.tenant_id=t AND s.branch_id=b)); END $$;
REVOKE ALL ON FUNCTION public.agenda_resources(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.agenda_resources(uuid,uuid) TO authenticated,service_role;
CREATE FUNCTION public.replace_branch_hours(t uuid,b uuid,hours jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NOT public.can_access(t,'branches','write',b) OR NOT public.can_access(t,'branches','read',b) THEN RAISE EXCEPTION 'Unidade não autorizada'; END IF;
IF jsonb_typeof(hours)<>'array' THEN RAISE EXCEPTION 'Horários inválidos'; END IF;
DELETE FROM public.branch_weekly_hours WHERE tenant_id=t AND branch_id=b;
INSERT INTO public.branch_weekly_hours(tenant_id,branch_id,weekday,starts_at,ends_at) SELECT t,b,(value->>'weekday')::integer,(value->>'starts_at')::time,(value->>'ends_at')::time FROM jsonb_array_elements(hours); END $$;
REVOKE ALL ON FUNCTION public.replace_branch_hours(uuid,uuid,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.replace_branch_hours(uuid,uuid,jsonb) TO authenticated,service_role;