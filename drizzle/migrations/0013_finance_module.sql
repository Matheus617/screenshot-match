CREATE TABLE public.financial_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL CHECK(length(trim(name))>1), kind text NOT NULL DEFAULT 'client' CHECK(kind IN ('client','supplier','other')), contact text NOT NULL DEFAULT '', document text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,id));
GRANT SELECT,INSERT,UPDATE ON public.financial_accounts TO authenticated; GRANT ALL ON public.financial_accounts TO service_role;
ALTER TABLE public.financial_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY financial_accounts_read ON public.financial_accounts FOR SELECT TO authenticated USING(public.can_access(tenant_id,'finance','read'));
CREATE POLICY financial_accounts_create ON public.financial_accounts FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'finance','write'));
CREATE POLICY financial_accounts_update ON public.financial_accounts FOR UPDATE TO authenticated USING(public.can_access(tenant_id,'finance','write')) WITH CHECK(public.can_access(tenant_id,'finance','write'));
CREATE TRIGGER audit_financial_accounts AFTER INSERT OR UPDATE ON public.financial_accounts FOR EACH ROW EXECUTE FUNCTION public.audit_change();

CREATE TABLE public.financial_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), branch_id uuid NOT NULL, account_id uuid, kind text NOT NULL CHECK(kind IN ('in','out')), description text NOT NULL CHECK(length(trim(description))>1), category text NOT NULL DEFAULT '', amount numeric(12,2) NOT NULL CHECK(amount>0), due_date date NOT NULL, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')), paid_at date, payment_method text NOT NULL DEFAULT '', created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(tenant_id,branch_id) REFERENCES public.branches(tenant_id,id), FOREIGN KEY(tenant_id,account_id) REFERENCES public.financial_accounts(tenant_id,id), CHECK(status='open' OR paid_at IS NOT NULL));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.financial_entries TO authenticated; GRANT ALL ON public.financial_entries TO service_role;
ALTER TABLE public.financial_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY financial_entries_read ON public.financial_entries FOR SELECT TO authenticated USING(public.can_access(tenant_id,'finance','read',branch_id));
CREATE POLICY financial_entries_create ON public.financial_entries FOR INSERT TO authenticated WITH CHECK(public.can_access(tenant_id,'finance','write',branch_id));
CREATE POLICY financial_entries_update ON public.financial_entries FOR UPDATE TO authenticated USING(public.can_access(tenant_id,'finance','write',branch_id)) WITH CHECK(public.can_access(tenant_id,'finance','write',branch_id));
CREATE POLICY financial_entries_delete ON public.financial_entries FOR DELETE TO authenticated USING(public.can_access(tenant_id,'finance','write',branch_id));
CREATE POLICY branches_finance_read ON public.branches FOR SELECT TO authenticated USING(public.can_access(tenant_id,'finance','read',id));
CREATE INDEX financial_entries_tenant_due ON public.financial_entries(tenant_id,due_date);
CREATE FUNCTION public.normalize_financial_entry() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
IF NEW.status='closed' AND NEW.paid_at IS NULL THEN NEW.paid_at:=current_date; END IF;
IF NEW.status='open' THEN NEW.paid_at:=NULL; NEW.payment_method:=''; END IF;
IF TG_OP='UPDATE' THEN NEW.created_by:=OLD.created_by; NEW.created_at:=OLD.created_at; END IF;
NEW.updated_at:=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.normalize_financial_entry() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER normalize_financial_entry BEFORE INSERT OR UPDATE ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION public.normalize_financial_entry();
CREATE TRIGGER audit_financial_entries AFTER INSERT OR UPDATE OR DELETE ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION public.audit_change();

CREATE FUNCTION public.finance_history(t uuid, e uuid) RETURNS TABLE(action text, created_at timestamptz, actor_name text, changes jsonb) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b uuid; BEGIN
SELECT coalesce((SELECT l.changes->'after'->>'branch_id' FROM public.audit_logs l WHERE l.tenant_id=t AND l.entity='financial_entries' AND l.record_id=e::text AND l.changes->'after' IS NOT NULL AND l.changes->'after'<>'null'::jsonb ORDER BY l.created_at DESC LIMIT 1),(SELECT l.changes->'before'->>'branch_id' FROM public.audit_logs l WHERE l.tenant_id=t AND l.entity='financial_entries' AND l.record_id=e::text ORDER BY l.created_at DESC LIMIT 1))::uuid INTO b;
IF b IS NULL OR NOT public.can_access(t,'finance','read',b) THEN RETURN; END IF;
RETURN QUERY SELECT l.action, l.created_at, coalesce(p.full_name,''), l.changes FROM public.audit_logs l LEFT JOIN public.profiles p ON p.id=l.actor_id WHERE l.tenant_id=t AND l.entity='financial_entries' AND l.record_id=e::text ORDER BY l.created_at DESC LIMIT 100;
END $$;
REVOKE ALL ON FUNCTION public.finance_history(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.finance_history(uuid,uuid) TO authenticated,service_role;