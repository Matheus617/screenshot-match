CREATE TABLE public.products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), branch_id uuid NOT NULL, name text NOT NULL CHECK(length(trim(name))>1), description text NOT NULL DEFAULT '', price numeric(12,2) NOT NULL DEFAULT 0 CHECK(price>=0), commission_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK(commission_percent BETWEEN 0 AND 100), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,id), FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id));
GRANT SELECT,INSERT,UPDATE ON public.products TO authenticated; GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY products_read ON public.products FOR SELECT TO authenticated USING(public.can_access(tenant_id,'products','read',branch_id));
CREATE POLICY products_create ON public.products FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'products','write',branch_id));
CREATE POLICY products_update ON public.products FOR UPDATE TO authenticated USING(public.can_access(tenant_id,'products','write',branch_id)) WITH CHECK(public.can_access(tenant_id,'products','write',branch_id));
CREATE POLICY branches_products_read ON public.branches FOR SELECT TO authenticated USING(public.can_access(tenant_id,'products','read',id));
CREATE INDEX products_tenant_branch ON public.products(tenant_id,branch_id);
CREATE TRIGGER audit_products AFTER INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.audit_change();

ALTER TABLE public.appointments ADD COLUMN commission_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK(commission_percent BETWEEN 0 AND 100);
UPDATE public.appointments a SET commission_percent=s.commission_percent FROM public.services s WHERE s.tenant_id=a.tenant_id AND s.id=a.service_id;
CREATE FUNCTION public.appointment_commission_snapshot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF TG_OP='INSERT' OR NEW.service_id IS DISTINCT FROM OLD.service_id OR NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
SELECT coalesce((SELECT commission_percent FROM public.services WHERE tenant_id=NEW.tenant_id AND id=NEW.service_id),0) INTO NEW.commission_percent;
ELSE NEW.commission_percent:=OLD.commission_percent; END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.appointment_commission_snapshot() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER appointment_commission_snapshot BEFORE INSERT OR UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.appointment_commission_snapshot();

CREATE TABLE public.appointment_products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), branch_id uuid NOT NULL, appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE, product_id uuid NOT NULL, professional_id uuid NOT NULL, quantity integer NOT NULL DEFAULT 1 CHECK(quantity>0), unit_price numeric(12,2) NOT NULL DEFAULT 0 CHECK(unit_price>=0), commission_percent numeric(5,2) NOT NULL DEFAULT 0, product_name text NOT NULL DEFAULT '', created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(tenant_id,product_id) REFERENCES public.products(tenant_id,id));
GRANT SELECT,INSERT,DELETE ON public.appointment_products TO authenticated; GRANT ALL ON public.appointment_products TO service_role;
ALTER TABLE public.appointment_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY appointment_products_read ON public.appointment_products FOR SELECT TO authenticated USING(public.can_access(tenant_id,'agenda','read',branch_id) OR public.can_access(tenant_id,'reports','read',branch_id));
CREATE POLICY appointment_products_create ON public.appointment_products FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'agenda','write',branch_id) AND EXISTS(SELECT 1 FROM public.tenant_modules m WHERE m.tenant_id=appointment_products.tenant_id AND m.module_key='products' AND m.enabled));
CREATE POLICY appointment_products_delete ON public.appointment_products FOR DELETE TO authenticated USING(public.can_access(tenant_id,'agenda','write',branch_id));
CREATE INDEX appointment_products_appointment ON public.appointment_products(tenant_id,appointment_id);
CREATE FUNCTION public.validate_appointment_product() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE appt public.appointments; prod public.products; BEGIN
SELECT * INTO appt FROM public.appointments WHERE id=NEW.appointment_id AND tenant_id=NEW.tenant_id;
SELECT * INTO prod FROM public.products WHERE tenant_id=NEW.tenant_id AND id=NEW.product_id AND active;
IF appt.id IS NULL OR prod.id IS NULL OR prod.branch_id<>appt.branch_id THEN RAISE EXCEPTION 'Produto indisponível para esta unidade'; END IF;
IF appt.status='cancelled' THEN RAISE EXCEPTION 'Visita cancelada'; END IF;
NEW.branch_id:=appt.branch_id; NEW.professional_id:=appt.professional_id; NEW.unit_price:=prod.price; NEW.commission_percent:=prod.commission_percent; NEW.product_name:=prod.name; NEW.created_by:=auth.uid(); NEW.created_at:=now();
RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.validate_appointment_product() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_appointment_product BEFORE INSERT ON public.appointment_products FOR EACH ROW EXECUTE FUNCTION public.validate_appointment_product();
CREATE TRIGGER audit_appointment_products AFTER INSERT OR DELETE ON public.appointment_products FOR EACH ROW EXECUTE FUNCTION public.audit_change();