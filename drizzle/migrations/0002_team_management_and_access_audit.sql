CREATE FUNCTION public.can_manage_team_member(t uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT public.is_tenant_manager(t) AND EXISTS(SELECT 1 FROM public.tenant_users WHERE tenant_id=t AND user_id=u AND role<>'owner' AND user_id<>auth.uid()) $$;
REVOKE ALL ON FUNCTION public.can_manage_team_member(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_manage_team_member(uuid,uuid) TO authenticated,service_role;
CREATE POLICY profiles_team_read ON public.profiles FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.tenant_users u WHERE u.user_id=profiles.id AND public.is_tenant_manager(u.tenant_id)) OR public.is_super_admin());
DROP POLICY permission_manage ON public.user_permissions;
CREATE POLICY permission_manage ON public.user_permissions FOR ALL TO authenticated USING(public.can_manage_team_member(tenant_id,user_id)) WITH CHECK(public.can_manage_team_member(tenant_id,user_id));
CREATE POLICY branches_manager_read ON public.branches FOR SELECT TO authenticated USING(public.is_tenant_manager(tenant_id));
CREATE FUNCTION public.save_team_member(t uuid,u uuid,new_role text,new_active boolean,permissions jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE p jsonb; target public.tenant_users; BEGIN
IF NOT public.is_tenant_manager(t) THEN RAISE EXCEPTION 'Acesso não autorizado'; END IF;
SELECT * INTO target FROM public.tenant_users WHERE tenant_id=t AND user_id=u FOR UPDATE;
IF target.id IS NULL OR target.role='owner' OR u=auth.uid() THEN RAISE EXCEPTION 'Não autorizado a alterar este membro'; END IF;
IF new_role IS NULL OR new_role NOT IN ('admin','receptionist','professional','finance') OR new_active IS NULL THEN RAISE EXCEPTION 'Cargo ou situação inválidos'; END IF;
IF jsonb_typeof(permissions)<>'array' OR permissions IS NULL OR jsonb_array_length(permissions)>500 THEN RAISE EXCEPTION 'Permissões inválidas'; END IF;
FOR p IN SELECT value FROM jsonb_array_elements(permissions) LOOP
IF p->>'action' IS NULL OR p->>'action' NOT IN ('read','write','manage') OR jsonb_typeof(p->'allowed') IS DISTINCT FROM 'boolean' OR NOT EXISTS(SELECT 1 FROM public.tenant_modules WHERE tenant_id=t AND module_key=p->>'module_key' AND enabled) THEN RAISE EXCEPTION 'Módulo ou ação inválidos'; END IF;
IF p->>'branch_id' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.branches WHERE tenant_id=t AND id=(p->>'branch_id')::uuid) THEN RAISE EXCEPTION 'Unidade inválida'; END IF;
END LOOP;
UPDATE public.tenant_users SET role=new_role,active=new_active WHERE id=target.id;
DELETE FROM public.user_permissions WHERE tenant_id=t AND user_id=u;
FOR p IN SELECT value FROM jsonb_array_elements(permissions) LOOP
INSERT INTO public.user_permissions(tenant_id,user_id,module_key,action,branch_id,allowed) VALUES(t,u,p->>'module_key',p->>'action',(p->>'branch_id')::uuid,(p->>'allowed')::boolean);
END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.save_team_member(uuid,uuid,text,boolean,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_team_member(uuid,uuid,text,boolean,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.audit_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE row_data jsonb; tid uuid; BEGIN row_data=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END; tid=CASE WHEN TG_TABLE_NAME='tenants' THEN (row_data->>'id')::uuid ELSE (row_data->>'tenant_id')::uuid END; INSERT INTO public.audit_logs(tenant_id,actor_id,action,entity,record_id,changes) VALUES(tid,auth.uid(),TG_OP,TG_TABLE_NAME,coalesce(row_data->>'id',row_data->>'module_key'),CASE WHEN TG_TABLE_NAME IN ('clients','profiles') THEN '{}'::jsonb ELSE jsonb_build_object('before',CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) ELSE NULL END,'after',CASE WHEN TG_OP='DELETE' THEN NULL ELSE row_data-'token_hash' END) END); IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$;
CREATE TRIGGER audit_permissions_delete AFTER DELETE ON public.user_permissions FOR EACH ROW EXECUTE FUNCTION public.audit_change();
CREATE UNIQUE INDEX audit_session_event ON public.audit_logs(actor_id,tenant_id,action,record_id) NULLS NOT DISTINCT WHERE entity='auth';
CREATE FUNCTION public.record_session_access(event text DEFAULT 'LOGIN') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE sid text; BEGIN
IF auth.uid() IS NULL OR event NOT IN ('LOGIN','LOGOUT') OR event IS NULL THEN RAISE EXCEPTION 'Acesso não autorizado'; END IF;
sid=auth.jwt()->>'session_id';
IF sid IS NULL THEN RETURN; END IF;
INSERT INTO public.audit_logs(tenant_id,actor_id,action,entity,record_id)
SELECT tenant_id,auth.uid(),event,'auth',sid FROM public.tenant_users WHERE user_id=auth.uid() AND active ON CONFLICT DO NOTHING;
IF public.is_super_admin() THEN INSERT INTO public.audit_logs(actor_id,action,entity,record_id) VALUES(auth.uid(),event,'auth',sid) ON CONFLICT DO NOTHING; END IF;
END $$;
REVOKE ALL ON FUNCTION public.record_session_access(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_session_access(text) TO authenticated;