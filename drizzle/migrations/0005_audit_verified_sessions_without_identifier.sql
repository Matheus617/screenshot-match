CREATE OR REPLACE FUNCTION public.record_session_access(event text DEFAULT 'LOGIN') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE sid text; BEGIN
IF auth.uid() IS NULL OR event NOT IN ('LOGIN','LOGOUT') OR event IS NULL THEN RAISE EXCEPTION 'Acesso não autorizado'; END IF;
sid=coalesce(auth.jwt()->>'session_id',CASE WHEN auth.jwt()->>'iat' IS NOT NULL THEN auth.uid()::text||':'||(auth.jwt()->>'iat') END);
IF sid IS NULL THEN RETURN; END IF;
INSERT INTO public.audit_logs(tenant_id,actor_id,action,entity,record_id)
SELECT tenant_id,auth.uid(),event,'auth',sid FROM public.tenant_users WHERE user_id=auth.uid() AND active ON CONFLICT DO NOTHING;
IF public.is_super_admin() THEN INSERT INTO public.audit_logs(actor_id,action,entity,record_id) VALUES(auth.uid(),event,'auth',sid) ON CONFLICT DO NOTHING; END IF;
END $$;