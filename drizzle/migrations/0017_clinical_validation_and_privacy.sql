CREATE POLICY branches_clinical_read ON public.branches FOR SELECT TO authenticated USING(public.can_access(tenant_id,'clinical','read',id));
CREATE UNIQUE INDEX anamnesis_one_successor ON public.anamnesis_responses(previous_id) WHERE previous_id IS NOT NULL;
CREATE FUNCTION public.validate_anamnesis_answers() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ DECLARE q jsonb; v jsonb; qt text; opt jsonb; BEGIN
FOR q IN SELECT value FROM jsonb_array_elements(NEW.questions) LOOP
v:=NEW.answers->(q->>'id'); qt:=q->>'type';
IF coalesce((q->>'required')::boolean,false) AND (v IS NULL OR v='null'::jsonb OR v='""'::jsonb OR v='[]'::jsonb OR (qt='checkbox' AND v<>'true'::jsonb)) THEN RAISE EXCEPTION 'Resposta obrigatória: %',q->>'label'; END IF;
IF v IS NULL OR v='null'::jsonb OR v='""'::jsonb OR v='[]'::jsonb THEN CONTINUE; END IF;
IF qt IN ('yes_no','checkbox') AND jsonb_typeof(v)<>'boolean' THEN RAISE EXCEPTION 'Resposta inválida'; END IF;
IF qt='number' AND jsonb_typeof(v)<>'number' THEN RAISE EXCEPTION 'Resposta numérica inválida'; END IF;
IF qt IN ('short_text','long_text','date','single') AND jsonb_typeof(v)<>'string' THEN RAISE EXCEPTION 'Resposta textual inválida'; END IF;
IF qt IN ('short_text','long_text') AND trim(v#>>'{}')='' AND coalesce((q->>'required')::boolean,false) THEN RAISE EXCEPTION 'Resposta obrigatória: %',q->>'label'; END IF;
IF qt='date' THEN PERFORM (v#>>'{}')::date; END IF;
IF qt='single' AND NOT coalesce(q->'options','[]'::jsonb) @> jsonb_build_array(v) THEN RAISE EXCEPTION 'Opção inválida'; END IF;
IF qt='multiple' THEN
 IF jsonb_typeof(v)<>'array' THEN RAISE EXCEPTION 'Seleção múltipla inválida'; END IF;
 FOR opt IN SELECT value FROM jsonb_array_elements(v) LOOP IF NOT coalesce(q->'options','[]'::jsonb) @> jsonb_build_array(opt) THEN RAISE EXCEPTION 'Opção inválida'; END IF; END LOOP;
END IF;
END LOOP; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.validate_anamnesis_answers() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_anamnesis_answers BEFORE INSERT ON public.anamnesis_responses FOR EACH ROW EXECUTE FUNCTION public.validate_anamnesis_answers();

CREATE OR REPLACE FUNCTION public.audit_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE row_data jsonb; tid uuid; BEGIN
row_data=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
tid=CASE WHEN TG_TABLE_NAME='tenants' THEN (row_data->>'id')::uuid ELSE (row_data->>'tenant_id')::uuid END;
INSERT INTO public.audit_logs(tenant_id,actor_id,action,entity,record_id,changes) VALUES(tid,auth.uid(),TG_OP,TG_TABLE_NAME,coalesce(row_data->>'id',row_data->>'module_key'),CASE WHEN TG_TABLE_NAME IN ('clients','profiles','clinical_entries','clinical_documents','anamnesis_responses','anamnesis_templates') THEN '{}'::jsonb ELSE jsonb_build_object('before',CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) ELSE NULL END,'after',CASE WHEN TG_OP='DELETE' THEN NULL ELSE row_data-'token_hash' END) END);
IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$;
UPDATE public.audit_logs SET changes='{}'::jsonb WHERE entity IN ('clinical_entries','clinical_documents','anamnesis_responses','anamnesis_templates');

CREATE FUNCTION public.clinical_file_access(path text, action text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ DECLARE parts text[]; t uuid; b uuid; c uuid; BEGIN
parts:=string_to_array(path,'/'); IF array_length(parts,1)<>4 THEN RETURN false; END IF;
BEGIN t:=parts[1]::uuid; b:=parts[2]::uuid; c:=parts[3]::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END;
RETURN public.can_access(t,'clinical',action,b) AND EXISTS(SELECT 1 FROM public.clients WHERE tenant_id=t AND id=c) AND EXISTS(SELECT 1 FROM public.branches WHERE tenant_id=t AND id=b);
END $$;
REVOKE ALL ON FUNCTION public.clinical_file_access(text,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.clinical_file_access(text,text) TO authenticated,service_role;
DROP POLICY clinical_objects_read ON storage.objects;
DROP POLICY clinical_objects_create ON storage.objects;
CREATE POLICY clinical_objects_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='clinical-documents' AND public.clinical_file_access(name,'read') AND EXISTS(SELECT 1 FROM public.clinical_documents d WHERE d.storage_path=name));
CREATE POLICY clinical_objects_create ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='clinical-documents' AND public.clinical_file_access(name,'write'));
CREATE FUNCTION public.validate_clinical_document() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF NOT public.clinical_file_access(NEW.storage_path,'write') OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='clinical-documents' AND name=NEW.storage_path) THEN RAISE EXCEPTION 'Arquivo inválido'; END IF;
NEW.created_by:=auth.uid(); NEW.created_at:=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.validate_clinical_document() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_clinical_document BEFORE INSERT ON public.clinical_documents FOR EACH ROW EXECUTE FUNCTION public.validate_clinical_document();