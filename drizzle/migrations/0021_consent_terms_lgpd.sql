CREATE TABLE public.consent_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  term_key uuid NOT NULL DEFAULT gen_random_uuid(),
  version int NOT NULL DEFAULT 1 CHECK (version > 0),
  title text NOT NULL CHECK (length(trim(title)) > 2),
  body text NOT NULL CHECK (length(trim(body)) > 10),
  active boolean NOT NULL DEFAULT true,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (term_key, version)
);
GRANT SELECT, INSERT ON public.consent_terms TO authenticated;
GRANT UPDATE (active) ON public.consent_terms TO authenticated;
GRANT ALL ON public.consent_terms TO service_role;
ALTER TABLE public.consent_terms ENABLE ROW LEVEL SECURITY;
CREATE POLICY consent_terms_read ON public.consent_terms FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY consent_terms_create ON public.consent_terms FOR INSERT TO authenticated WITH CHECK (public.is_tenant_manager(tenant_id));
CREATE POLICY consent_terms_update ON public.consent_terms FOR UPDATE TO authenticated USING (public.is_tenant_manager(tenant_id)) WITH CHECK (public.is_tenant_manager(tenant_id));
CREATE INDEX consent_terms_tenant ON public.consent_terms(tenant_id, term_key, version);

CREATE FUNCTION public.consent_term_version() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE prev public.consent_terms;
BEGIN
  NEW.created_by := auth.uid();
  NEW.created_at := now();
  SELECT * INTO prev FROM public.consent_terms WHERE term_key = NEW.term_key ORDER BY version DESC LIMIT 1;
  IF FOUND THEN
    IF prev.tenant_id <> NEW.tenant_id THEN RAISE EXCEPTION 'Termo de outra empresa'; END IF;
    NEW.version := prev.version + 1;
    UPDATE public.consent_terms SET active = false WHERE term_key = NEW.term_key;
  ELSE
    NEW.version := 1;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.consent_term_version() FROM PUBLIC, anon;
CREATE TRIGGER consent_term_version BEFORE INSERT ON public.consent_terms FOR EACH ROW EXECUTE FUNCTION public.consent_term_version();
CREATE TRIGGER audit_consent_terms AFTER INSERT OR UPDATE ON public.consent_terms FOR EACH ROW EXECUTE FUNCTION public.audit_change();

CREATE TABLE public.client_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  branch_id uuid,
  client_id uuid NOT NULL REFERENCES public.clients(id),
  term_id uuid NOT NULL,
  term_key uuid NOT NULL,
  term_version int NOT NULL DEFAULT 0,
  term_title text NOT NULL DEFAULT '',
  term_body text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (status IN ('granted','revoked')),
  method text NOT NULL CHECK (method IN ('presencial','assinatura','digital','verbal')),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 1000),
  recorded_by uuid DEFAULT auth.uid(),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, term_id) REFERENCES public.consent_terms(tenant_id, id)
);
GRANT SELECT, INSERT ON public.client_consents TO authenticated;
GRANT ALL ON public.client_consents TO service_role;
ALTER TABLE public.client_consents ENABLE ROW LEVEL SECURITY;
CREATE POLICY client_consents_read ON public.client_consents FOR SELECT TO authenticated USING (public.can_access(tenant_id,'clients','read',branch_id));
CREATE POLICY client_consents_create ON public.client_consents FOR INSERT TO authenticated WITH CHECK (public.can_access(tenant_id,'clients','write',branch_id));
CREATE INDEX client_consents_client ON public.client_consents(tenant_id, client_id, recorded_at DESC);

CREATE FUNCTION public.client_consent_snapshot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.clients; tm public.consent_terms;
BEGIN
  SELECT * INTO c FROM public.clients WHERE id = NEW.client_id AND tenant_id = NEW.tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente não pertence à empresa'; END IF;
  SELECT * INTO tm FROM public.consent_terms WHERE id = NEW.term_id AND tenant_id = NEW.tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Termo não pertence à empresa'; END IF;
  IF NEW.status = 'granted' AND NOT tm.active THEN RAISE EXCEPTION 'Use a versão vigente do termo'; END IF;
  NEW.branch_id := c.branch_id;
  NEW.term_key := tm.term_key;
  NEW.term_version := tm.version;
  NEW.term_title := tm.title;
  NEW.term_body := tm.body;
  NEW.recorded_by := auth.uid();
  NEW.recorded_at := now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.client_consent_snapshot() FROM PUBLIC, anon;
CREATE TRIGGER client_consent_snapshot BEFORE INSERT ON public.client_consents FOR EACH ROW EXECUTE FUNCTION public.client_consent_snapshot();
CREATE TRIGGER audit_client_consents AFTER INSERT ON public.client_consents FOR EACH ROW EXECUTE FUNCTION public.audit_change();