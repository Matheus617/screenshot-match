CREATE FUNCTION public.clinical_any(t uuid, a text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
SELECT public.can_access(t,'clinical',a) OR EXISTS(SELECT 1 FROM public.branches b WHERE b.tenant_id=t AND public.can_access(t,'clinical',a,b.id)) $$;
REVOKE ALL ON FUNCTION public.clinical_any(uuid,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.clinical_any(uuid,text) TO authenticated,service_role;

CREATE FUNCTION public.set_own_clinical_access(t uuid, allowed boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NOT EXISTS(SELECT 1 FROM public.tenant_users WHERE tenant_id=t AND user_id=auth.uid() AND role='owner' AND active) THEN RAISE EXCEPTION 'Somente o proprietário pode ativar a própria autorização clínica'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.tenant_modules WHERE tenant_id=t AND module_key='clinical' AND enabled) THEN RAISE EXCEPTION 'Módulo clínico não contratado'; END IF;
DELETE FROM public.user_permissions WHERE tenant_id=t AND user_id=auth.uid() AND module_key='clinical' AND branch_id IS NULL;
INSERT INTO public.user_permissions(tenant_id,user_id,module_key,action,allowed) VALUES(t,auth.uid(),'clinical','read',allowed),(t,auth.uid(),'clinical','write',allowed);
END $$;
REVOKE ALL ON FUNCTION public.set_own_clinical_access(uuid,boolean) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.set_own_clinical_access(uuid,boolean) TO authenticated,service_role;

CREATE TABLE public.anamnesis_templates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL CHECK(length(trim(name))>1), description text NOT NULL DEFAULT '', specialty text NOT NULL DEFAULT '', questions jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(questions)='array'), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,id));
GRANT SELECT,INSERT,UPDATE ON public.anamnesis_templates TO authenticated; GRANT ALL ON public.anamnesis_templates TO service_role;
ALTER TABLE public.anamnesis_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY anamnesis_templates_read ON public.anamnesis_templates FOR SELECT TO authenticated USING(public.clinical_any(tenant_id,'read'));
CREATE POLICY anamnesis_templates_create ON public.anamnesis_templates FOR INSERT TO authenticated WITH CHECK(public.clinical_any(tenant_id,'write'));
CREATE POLICY anamnesis_templates_update ON public.anamnesis_templates FOR UPDATE TO authenticated USING(public.clinical_any(tenant_id,'write')) WITH CHECK(public.clinical_any(tenant_id,'write'));
CREATE TRIGGER audit_anamnesis_templates AFTER INSERT OR UPDATE ON public.anamnesis_templates FOR EACH ROW EXECUTE FUNCTION public.audit_change();

CREATE TABLE public.anamnesis_responses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), branch_id uuid NOT NULL, client_id uuid NOT NULL, appointment_id uuid REFERENCES public.appointments(id), professional_id uuid, template_id uuid NOT NULL, template_name text NOT NULL DEFAULT '', questions jsonb NOT NULL DEFAULT '[]', answers jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(answers)='object'), version integer NOT NULL DEFAULT 1, previous_id uuid REFERENCES public.anamnesis_responses(id), created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id), FOREIGN KEY(tenant_id,client_id) REFERENCES public.clients(tenant_id,id), FOREIGN KEY(tenant_id,template_id) REFERENCES public.anamnesis_templates(tenant_id,id));
GRANT SELECT,INSERT ON public.anamnesis_responses TO authenticated; GRANT ALL ON public.anamnesis_responses TO service_role;
ALTER TABLE public.anamnesis_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY anamnesis_responses_read ON public.anamnesis_responses FOR SELECT TO authenticated USING(public.can_access(tenant_id,'clinical','read',branch_id));
CREATE POLICY anamnesis_responses_create ON public.anamnesis_responses FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'clinical','write',branch_id));
CREATE INDEX anamnesis_responses_client ON public.anamnesis_responses(tenant_id,client_id);
CREATE FUNCTION public.prepare_anamnesis_response() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE tpl public.anamnesis_templates; prev public.anamnesis_responses; BEGIN
SELECT * INTO tpl FROM public.anamnesis_templates WHERE tenant_id=NEW.tenant_id AND id=NEW.template_id;
IF NEW.previous_id IS NOT NULL THEN
  SELECT * INTO prev FROM public.anamnesis_responses WHERE id=NEW.previous_id AND tenant_id=NEW.tenant_id;
  IF prev.id IS NULL OR prev.client_id<>NEW.client_id OR prev.template_id<>NEW.template_id OR EXISTS(SELECT 1 FROM public.anamnesis_responses WHERE previous_id=prev.id) THEN RAISE EXCEPTION 'Versão anterior inválida'; END IF;
  NEW.version:=prev.version+1; NEW.questions:=prev.questions; NEW.template_name:=prev.template_name; NEW.branch_id:=prev.branch_id; NEW.appointment_id:=prev.appointment_id; NEW.professional_id:=prev.professional_id;
ELSE
  IF tpl.id IS NULL OR NOT tpl.active THEN RAISE EXCEPTION 'Modelo de anamnese indisponível'; END IF;
  NEW.version:=1; NEW.questions:=tpl.questions; NEW.template_name:=tpl.name;
  IF NEW.appointment_id IS NOT NULL THEN
    SELECT professional_id INTO NEW.professional_id FROM public.appointments WHERE id=NEW.appointment_id AND tenant_id=NEW.tenant_id AND client_id=NEW.client_id AND branch_id=NEW.branch_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'A visita não pertence a este cliente nesta unidade'; END IF;
  END IF;
END IF;
NEW.created_by:=auth.uid(); NEW.created_at:=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.prepare_anamnesis_response() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER prepare_anamnesis_response BEFORE INSERT ON public.anamnesis_responses FOR EACH ROW EXECUTE FUNCTION public.prepare_anamnesis_response();
CREATE TRIGGER audit_anamnesis_responses AFTER INSERT ON public.anamnesis_responses FOR EACH ROW EXECUTE FUNCTION public.audit_change();

CREATE TABLE public.clinical_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), branch_id uuid NOT NULL, client_id uuid NOT NULL, kind text NOT NULL DEFAULT 'session' CHECK(kind IN ('session','note')), entry_date date NOT NULL DEFAULT current_date, professional_id uuid, session_number integer CHECK(session_number IS NULL OR session_number>0), description text NOT NULL CHECK(length(trim(description))>0), notes text NOT NULL DEFAULT '', created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id), FOREIGN KEY(tenant_id,client_id) REFERENCES public.clients(tenant_id,id), FOREIGN KEY(tenant_id,professional_id) REFERENCES public.professionals(tenant_id,id));
GRANT SELECT,INSERT,UPDATE ON public.clinical_entries TO authenticated; GRANT ALL ON public.clinical_entries TO service_role;
ALTER TABLE public.clinical_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY clinical_entries_read ON public.clinical_entries FOR SELECT TO authenticated USING(public.can_access(tenant_id,'clinical','read',branch_id));
CREATE POLICY clinical_entries_create ON public.clinical_entries FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'clinical','write',branch_id));
CREATE POLICY clinical_entries_update ON public.clinical_entries FOR UPDATE TO authenticated USING(public.can_access(tenant_id,'clinical','write',branch_id)) WITH CHECK(public.can_access(tenant_id,'clinical','write',branch_id));
CREATE INDEX clinical_entries_client ON public.clinical_entries(tenant_id,client_id);
CREATE FUNCTION public.stamp_clinical_entry() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
IF TG_OP='UPDATE' THEN NEW.created_by:=OLD.created_by; NEW.created_at:=OLD.created_at; NEW.client_id:=OLD.client_id; ELSE NEW.created_by:=auth.uid(); NEW.created_at:=now(); END IF;
NEW.updated_at:=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.stamp_clinical_entry() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER stamp_clinical_entry BEFORE INSERT OR UPDATE ON public.clinical_entries FOR EACH ROW EXECUTE FUNCTION public.stamp_clinical_entry();
CREATE TRIGGER audit_clinical_entries AFTER INSERT OR UPDATE ON public.clinical_entries FOR EACH ROW EXECUTE FUNCTION public.audit_change();

CREATE TABLE public.clinical_documents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), branch_id uuid NOT NULL, client_id uuid NOT NULL, category text NOT NULL DEFAULT 'document' CHECK(category IN ('document','exam')), name text NOT NULL CHECK(length(trim(name))>0), storage_path text NOT NULL UNIQUE, mime_type text NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','application/pdf')), size_bytes integer NOT NULL CHECK(size_bytes>0 AND size_bytes<=15728640), created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id), FOREIGN KEY(tenant_id,client_id) REFERENCES public.clients(tenant_id,id), CHECK(storage_path LIKE tenant_id::text||'/'||branch_id::text||'/'||client_id::text||'/%'));
GRANT SELECT,INSERT ON public.clinical_documents TO authenticated; GRANT ALL ON public.clinical_documents TO service_role;
ALTER TABLE public.clinical_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY clinical_documents_read ON public.clinical_documents FOR SELECT TO authenticated USING(public.can_access(tenant_id,'clinical','read',branch_id));
CREATE POLICY clinical_documents_create ON public.clinical_documents FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'clinical','write',branch_id) AND created_by=auth.uid());
CREATE INDEX clinical_documents_client ON public.clinical_documents(tenant_id,client_id);
CREATE TRIGGER audit_clinical_documents AFTER INSERT ON public.clinical_documents FOR EACH ROW EXECUTE FUNCTION public.audit_change();

CREATE POLICY clinical_objects_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='clinical-documents' AND public.can_access((storage.foldername(name))[1]::uuid,'clinical','read',(storage.foldername(name))[2]::uuid));
CREATE POLICY clinical_objects_create ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='clinical-documents' AND public.can_access((storage.foldername(name))[1]::uuid,'clinical','write',(storage.foldername(name))[2]::uuid));

CREATE FUNCTION public.log_clinical_view(t uuid, c uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NOT public.clinical_any(t,'read') OR NOT EXISTS(SELECT 1 FROM public.clients WHERE tenant_id=t AND id=c) THEN RAISE EXCEPTION 'Acesso clínico não autorizado'; END IF;
INSERT INTO public.audit_logs(tenant_id,actor_id,action,entity,record_id,changes) VALUES(t,auth.uid(),'VIEW','clinical_record',c::text,'{}'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.log_clinical_view(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.log_clinical_view(uuid,uuid) TO authenticated,service_role;