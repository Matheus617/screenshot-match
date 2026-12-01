CREATE FUNCTION public.clinical_people(t uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NOT public.clinical_any(t,'read') THEN RETURN jsonb_build_object('clients','[]'::jsonb,'professionals','[]'::jsonb); END IF;
RETURN jsonb_build_object(
 'clients',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name) FROM public.clients WHERE tenant_id=t),'[]'::jsonb),
 'professionals',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'branch_id',branch_id) ORDER BY name) FROM public.professionals WHERE tenant_id=t AND active),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.clinical_people(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.clinical_people(uuid) TO authenticated,service_role;