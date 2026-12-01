CREATE TABLE public.appointment_series (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), branch_id uuid NOT NULL, frequency text NOT NULL CHECK(frequency IN ('weekly','biweekly','monthly')), sessions integer NOT NULL CHECK(sessions BETWEEN 2 AND 52), created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,id), FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id));
GRANT SELECT,INSERT ON public.appointment_series TO authenticated; GRANT ALL ON public.appointment_series TO service_role;
ALTER TABLE public.appointment_series ENABLE ROW LEVEL SECURITY;
CREATE POLICY series_read ON public.appointment_series FOR SELECT TO authenticated USING(public.can_access(tenant_id,'agenda','read',branch_id));
CREATE POLICY series_create ON public.appointment_series FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'agenda','write',branch_id) AND EXISTS(SELECT 1 FROM public.tenant_modules m WHERE m.tenant_id=appointment_series.tenant_id AND m.module_key='recurrence' AND m.enabled));
CREATE TRIGGER audit_appointment_series AFTER INSERT ON public.appointment_series FOR EACH ROW EXECUTE FUNCTION public.audit_change();
ALTER TABLE public.appointments ADD COLUMN series_id uuid, ADD COLUMN series_index integer, ADD CONSTRAINT appointments_series_fk FOREIGN KEY(tenant_id,series_id) REFERENCES public.appointment_series(tenant_id,id);
CREATE INDEX appointments_series ON public.appointments(tenant_id,series_id) WHERE series_id IS NOT NULL;

CREATE FUNCTION public.schedule_recurrence(t uuid, base jsonb, frequency text, starts timestamp[], dry_run boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE results jsonb := '[]'::jsonb; s timestamp; i int := 0; sid uuid; b uuid := (base->>'branch_id')::uuid;
BEGIN
IF coalesce(array_length(starts,1),0) NOT BETWEEN 2 AND 52 OR frequency NOT IN ('weekly','biweekly','monthly') THEN RAISE EXCEPTION 'Recorrência inválida'; END IF;
IF NOT public.can_access(t,'agenda','write',b) OR NOT EXISTS(SELECT 1 FROM public.tenant_modules WHERE tenant_id=t AND module_key='recurrence' AND enabled) THEN RAISE EXCEPTION 'Recorrência não autorizada'; END IF;
IF NOT dry_run THEN INSERT INTO public.appointment_series(tenant_id,branch_id,frequency,sessions,created_by) VALUES(t,b,frequency,array_length(starts,1),auth.uid()) RETURNING id INTO sid; END IF;
FOREACH s IN ARRAY starts LOOP
  i := i+1;
  BEGIN
    INSERT INTO public.appointments(tenant_id,branch_id,client_id,professional_id,service_id,room,starts_at,ends_at,duration_minutes,notes,series_id,series_index)
    VALUES(t,b,(base->>'client_id')::uuid,(base->>'professional_id')::uuid,(base->>'service_id')::uuid,coalesce(base->>'room',''),s,s,1,coalesce(base->>'notes',''),sid,i);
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
REVOKE ALL ON FUNCTION public.schedule_recurrence(uuid,jsonb,text,timestamp[],boolean) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.schedule_recurrence(uuid,jsonb,text,timestamp[],boolean) TO authenticated,service_role;

CREATE FUNCTION public.series_summary(t uuid, s uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
SELECT jsonb_build_object('frequency',x.frequency,'sessions',x.sessions,
 'completed',count(a.id) FILTER (WHERE a.status='completed'),
 'cancelled',count(a.id) FILTER (WHERE a.status IN ('cancelled','no_show')),
 'future',count(a.id) FILTER (WHERE a.status NOT IN ('completed','cancelled','no_show')),
 'remaining',x.sessions-count(a.id) FILTER (WHERE a.status='completed'))
FROM public.appointment_series x LEFT JOIN public.appointments a ON a.tenant_id=x.tenant_id AND a.series_id=x.id
WHERE x.tenant_id=t AND x.id=s GROUP BY x.id $$;
REVOKE ALL ON FUNCTION public.series_summary(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.series_summary(uuid,uuid) TO authenticated,service_role;