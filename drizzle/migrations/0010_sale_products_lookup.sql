CREATE FUNCTION public.sale_products(t uuid,b uuid) RETURNS TABLE(id uuid,name text,price numeric,commission_percent numeric) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
SELECT p.id,p.name,p.price,p.commission_percent FROM public.products p
WHERE p.tenant_id=t AND p.branch_id=b AND p.active AND public.can_access(t,'agenda','write',b)
AND EXISTS(SELECT 1 FROM public.tenant_modules m WHERE m.tenant_id=t AND m.module_key='products' AND m.enabled)
ORDER BY p.name $$;
REVOKE ALL ON FUNCTION public.sale_products(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.sale_products(uuid,uuid) TO authenticated,service_role;