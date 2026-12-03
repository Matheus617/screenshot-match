ALTER TABLE public.tenants ADD COLUMN logo_path text;

CREATE FUNCTION public.set_tenant_logo(t uuid, path text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NOT public.is_tenant_manager(t) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF path IS NOT NULL AND split_part(path,'/',1) <> t::text THEN RAISE EXCEPTION 'Caminho inválido'; END IF;
  UPDATE public.tenants SET logo_path = path WHERE id = t;
END $$;
REVOKE ALL ON FUNCTION public.set_tenant_logo(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_tenant_logo(uuid,text) TO authenticated, service_role;

CREATE POLICY tenant_logos_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'tenant-logos' AND public.is_tenant_manager(((storage.foldername(name))[1])::uuid));
CREATE POLICY tenant_logos_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'tenant-logos' AND public.is_tenant_manager(((storage.foldername(name))[1])::uuid));
CREATE POLICY tenant_logos_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'tenant-logos' AND public.is_tenant_manager(((storage.foldername(name))[1])::uuid));

CREATE TABLE public.commercial_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) > 1),
  description text NOT NULL DEFAULT '',
  setup_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (setup_amount >= 0),
  monthly_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (monthly_amount >= 0),
  modules text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.commercial_packages TO authenticated;
GRANT ALL ON public.commercial_packages TO service_role;
ALTER TABLE public.commercial_packages ENABLE ROW LEVEL SECURITY;
CREATE POLICY packages_admin ON public.commercial_packages FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());