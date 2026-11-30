-- ==============================================================================
-- RESOLUÇÃO COMPLETA DOS ALERTAS DO SUPABASE SECURITY & PERFORMANCE ADVISOR
-- Fratres Barbearia - 100% IDEMPOTENTE (Pode ser executado múltiplas vezes sem erros)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. FUNÇÕES AUXILIARES DE CONTEXTO RLS COM SEARCH_PATH SEGURO
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_auth_org_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id FROM public.users 
  WHERE id = auth.uid() OR auth_user_id = auth.uid() 
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_auth_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users 
  WHERE id = auth.uid() OR auth_user_id = auth.uid() 
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_auth_org_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_auth_user_role() TO anon, authenticated;


-- ------------------------------------------------------------------------------
-- 1. CORREÇÃO DOS ALERTAS CRÍTICOS: Security Definer View
-- Transforma as Views em "security_invoker = true" para eliminar o alerta crítico,
-- mantendo a proteção estrita via RLS e permissões de colunas específicas.
-- ------------------------------------------------------------------------------

-- A. VIEW horarios_ocupados
DROP VIEW IF EXISTS public.horarios_ocupados CASCADE;

CREATE OR REPLACE VIEW public.horarios_ocupados 
WITH (security_invoker = true)
AS
SELECT 
  id,
  organization_id,
  user_id,
  start_time,
  end_time,
  status
FROM public.appointments
WHERE status IN ('confirmed', 'completed', 'pending');

GRANT SELECT ON public.horarios_ocupados TO anon, authenticated;

-- Permitir que anon consulte apenas status de agendamento na tabela base appointments (para alimentar a view)
-- Concede permissão de SELECT apenas nas colunas não sensíveis (sem vazar nome ou telefone de clientes)
GRANT SELECT (id, organization_id, user_id, start_time, end_time, status) ON public.appointments TO anon;

DROP POLICY IF EXISTS "Anon Read Busy Slots" ON public.appointments;
CREATE POLICY "Anon Read Busy Slots" ON public.appointments
  FOR SELECT TO anon
  USING (status IN ('confirmed', 'completed', 'pending'));


-- B. VIEW barbeiros_publicos
DROP VIEW IF EXISTS public.barbeiros_publicos CASCADE;

CREATE OR REPLACE VIEW public.barbeiros_publicos 
WITH (security_invoker = true)
AS
SELECT 
  id,
  organization_id,
  full_name,
  role,
  avatar_url,
  rating,
  active,
  discount_type,
  discount_value,
  discount_badge
FROM public.users
WHERE active = true;

GRANT SELECT ON public.barbeiros_publicos TO anon, authenticated;

-- Concede leitura anônima apenas nas colunas públicas da tabela users (sem expor senhas ou dados sensíveis)
GRANT SELECT (id, organization_id, full_name, role, avatar_url, rating, active, discount_type, discount_value, discount_badge) ON public.users TO anon;

DROP POLICY IF EXISTS "Anon Read Public Barbers" ON public.users;
CREATE POLICY "Anon Read Public Barbers" ON public.users
  FOR SELECT TO anon
  USING (active = true);


-- ------------------------------------------------------------------------------
-- 2. CORREÇÃO: Public Can Execute SECURITY DEFINER Function
-- Restringe a execução de barber_change_password apenas a usuários autenticados
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'barber_change_password') THEN
    REVOKE EXECUTE ON FUNCTION public.barber_change_password(text) FROM public, anon;
    GRANT EXECUTE ON FUNCTION public.barber_change_password(text) TO authenticated;
  END IF;
END $$;


-- ------------------------------------------------------------------------------
-- 3. CORREÇÃO: Function Search Path Mutable
-- Define search_path explícito para evitar vulnerabilidade de path injection
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'handle_new_user') THEN
    ALTER FUNCTION public.handle_new_user() SET search_path = public;
  END IF;
END $$;


-- ------------------------------------------------------------------------------
-- 4. CORREÇÃO: Multiple Permissive Policies & Auth RLS Initialization Plan
-- Separa as políticas entre anon e authenticated para evitar políticas concorrentes
-- e encapsula chamadas auth em subqueries (SELECT auth.uid()) para otimizar o plano
-- ------------------------------------------------------------------------------

-- Tabela ORGANIZATIONS
DROP POLICY IF EXISTS "Public Read Organizations" ON public.organizations;
DROP POLICY IF EXISTS "Tenant Manage Own Organization" ON public.organizations;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.organizations;
DROP POLICY IF EXISTS "Users can view their organization" ON public.organizations;
DROP POLICY IF EXISTS "Anon Read Organizations" ON public.organizations;
DROP POLICY IF EXISTS "Auth Manage Own Organization" ON public.organizations;

CREATE POLICY "Anon Read Organizations" ON public.organizations
  FOR SELECT TO anon USING (true);

CREATE POLICY "Auth Manage Own Organization" ON public.organizations
  FOR ALL TO authenticated
  USING (id = (SELECT public.get_auth_org_id()))
  WITH CHECK (id = (SELECT public.get_auth_org_id()));

-- Tabela SERVICES
DROP POLICY IF EXISTS "Public Read Services" ON public.services;
DROP POLICY IF EXISTS "Tenant Manage Own Services" ON public.services;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.services;
DROP POLICY IF EXISTS "Services read access" ON public.services;
DROP POLICY IF EXISTS "Anon Read Services" ON public.services;
DROP POLICY IF EXISTS "Auth Manage Own Services" ON public.services;

CREATE POLICY "Anon Read Services" ON public.services
  FOR SELECT TO anon USING (active = true);

CREATE POLICY "Auth Manage Own Services" ON public.services
  FOR ALL TO authenticated
  USING (organization_id = (SELECT public.get_auth_org_id()))
  WITH CHECK (organization_id = (SELECT public.get_auth_org_id()));

-- Tabela PRODUCTS
DROP POLICY IF EXISTS "Public Read Products" ON public.products;
DROP POLICY IF EXISTS "Tenant Manage Own Products" ON public.products;
DROP POLICY IF EXISTS "Anon Read Products" ON public.products;
DROP POLICY IF EXISTS "Auth Manage Own Products" ON public.products;

CREATE POLICY "Anon Read Products" ON public.products
  FOR SELECT TO anon USING (active = true);

CREATE POLICY "Auth Manage Own Products" ON public.products
  FOR ALL TO authenticated
  USING (organization_id = (SELECT public.get_auth_org_id()))
  WITH CHECK (organization_id = (SELECT public.get_auth_org_id()));

-- Tabela SCHEDULES
DROP POLICY IF EXISTS "Public Read Schedules" ON public.schedules;
DROP POLICY IF EXISTS "Tenant Manage Own Schedules" ON public.schedules;
DROP POLICY IF EXISTS "Anon Read Schedules" ON public.schedules;
DROP POLICY IF EXISTS "Auth Manage Own Schedules" ON public.schedules;

CREATE POLICY "Anon Read Schedules" ON public.schedules
  FOR SELECT TO anon USING (true);

CREATE POLICY "Auth Manage Own Schedules" ON public.schedules
  FOR ALL TO authenticated
  USING (organization_id = (SELECT public.get_auth_org_id()))
  WITH CHECK (organization_id = (SELECT public.get_auth_org_id()));

-- Tabela MEMBERSHIP_PLANS
DROP POLICY IF EXISTS "Public Read Plans" ON public.membership_plans;
DROP POLICY IF EXISTS "Public Read Active Plans" ON public.membership_plans;
DROP POLICY IF EXISTS "Tenant Manage Own Plans" ON public.membership_plans;
DROP POLICY IF EXISTS "Anon Read Active Plans" ON public.membership_plans;
DROP POLICY IF EXISTS "Auth Manage Own Plans" ON public.membership_plans;

CREATE POLICY "Anon Read Active Plans" ON public.membership_plans
  FOR SELECT TO anon USING (active = true);

CREATE POLICY "Auth Manage Own Plans" ON public.membership_plans
  FOR ALL TO authenticated
  USING (organization_id = (SELECT public.get_auth_org_id()))
  WITH CHECK (organization_id = (SELECT public.get_auth_org_id()));

-- Tabela CUSTOMER_SUBSCRIPTIONS
DROP POLICY IF EXISTS "Public Read Subscriptions" ON public.customer_subscriptions;
DROP POLICY IF EXISTS "Public Read Subscriptions Verification" ON public.customer_subscriptions;
DROP POLICY IF EXISTS "Tenant Manage Own Subscriptions" ON public.customer_subscriptions;
DROP POLICY IF EXISTS "Auth Manage Subscriptions" ON public.customer_subscriptions;

CREATE POLICY "Auth Manage Subscriptions" ON public.customer_subscriptions
  FOR ALL TO authenticated
  USING (organization_id = (SELECT public.get_auth_org_id()))
  WITH CHECK (organization_id = (SELECT public.get_auth_org_id()));

-- Tabela USERS
DROP POLICY IF EXISTS "Public Read Barbers" ON public.users;
DROP POLICY IF EXISTS "Public Read Users" ON public.users;
DROP POLICY IF EXISTS "Tenant Manage Own Team" ON public.users;
DROP POLICY IF EXISTS "Auth Users View Org Team" ON public.users;
DROP POLICY IF EXISTS "Auth Owners Manage Org Team" ON public.users;
DROP POLICY IF EXISTS "Users Update Own Profile" ON public.users;
DROP POLICY IF EXISTS "Anon Read Public Barbers" ON public.users;
DROP POLICY IF EXISTS "Auth View Org Team" ON public.users;
DROP POLICY IF EXISTS "Auth Manage Team Members" ON public.users;
DROP POLICY IF EXISTS "Auth Insert Team Members" ON public.users;
DROP POLICY IF EXISTS "Auth Update Team Members" ON public.users;
DROP POLICY IF EXISTS "Auth Delete Team Members" ON public.users;

-- 1. Leitura por anon apenas dos barbeiros ativos (definida acima)
CREATE POLICY "Anon Read Public Barbers" ON public.users
  FOR SELECT TO anon
  USING (active = true);

-- 2. Leitura por usuários autenticados da mesma organização (ÚNICA política permissiva para SELECT)
CREATE POLICY "Auth View Org Team" ON public.users
  FOR SELECT TO authenticated
  USING (
    organization_id = (SELECT public.get_auth_org_id()) 
    OR id = (SELECT auth.uid()) 
    OR auth_user_id = (SELECT auth.uid())
  );

-- 3. Modificação por donos/administradores ou pelo próprio usuário (Apenas INSERT, UPDATE e DELETE para não duplicar com SELECT)
CREATE POLICY "Auth Insert Team Members" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (
    (organization_id = (SELECT public.get_auth_org_id()) AND (SELECT public.get_auth_user_role()) IN ('owner', 'admin'))
    OR id = (SELECT auth.uid())
    OR auth_user_id = (SELECT auth.uid())
  );

CREATE POLICY "Auth Update Team Members" ON public.users
  FOR UPDATE TO authenticated
  USING (
    (organization_id = (SELECT public.get_auth_org_id()) AND (SELECT public.get_auth_user_role()) IN ('owner', 'admin'))
    OR id = (SELECT auth.uid())
    OR auth_user_id = (SELECT auth.uid())
  )
  WITH CHECK (
    (organization_id = (SELECT public.get_auth_org_id()) AND (SELECT public.get_auth_user_role()) IN ('owner', 'admin'))
    OR id = (SELECT auth.uid())
    OR auth_user_id = (SELECT auth.uid())
  );

CREATE POLICY "Auth Delete Team Members" ON public.users
  FOR DELETE TO authenticated
  USING (
    (organization_id = (SELECT public.get_auth_org_id()) AND (SELECT public.get_auth_user_role()) IN ('owner', 'admin'))
    OR id = (SELECT auth.uid())
    OR auth_user_id = (SELECT auth.uid())
  );

-- Tabela APPOINTMENTS
-- Permitir que clientes anônimos possam criar agendamentos pelo site público
GRANT INSERT ON public.appointments TO anon;

DROP POLICY IF EXISTS "Public Read Appointments" ON public.appointments;
DROP POLICY IF EXISTS "Public Create Appointment" ON public.appointments;
DROP POLICY IF EXISTS "Tenant Manage Own Appointments" ON public.appointments;
DROP POLICY IF EXISTS "Anon Insert Appointments" ON public.appointments;
DROP POLICY IF EXISTS "Barber Read Own Org Appointments" ON public.appointments;
DROP POLICY IF EXISTS "Barber Insert Own Org Appointments" ON public.appointments;
DROP POLICY IF EXISTS "Barber Update Own Org Appointments" ON public.appointments;
DROP POLICY IF EXISTS "Barber Delete Own Org Appointments" ON public.appointments;

CREATE POLICY "Anon Insert Appointments" ON public.appointments
  FOR INSERT TO anon
  WITH CHECK (
    status IN ('confirmed', 'pending')
    AND organization_id IS NOT NULL
    AND user_id IS NOT NULL
  );

CREATE POLICY "Barber Read Own Org Appointments" ON public.appointments
  FOR SELECT TO authenticated
  USING (organization_id = (SELECT public.get_auth_org_id()));

CREATE POLICY "Barber Insert Own Org Appointments" ON public.appointments
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = (SELECT public.get_auth_org_id()));

CREATE POLICY "Barber Update Own Org Appointments" ON public.appointments
  FOR UPDATE TO authenticated
  USING (organization_id = (SELECT public.get_auth_org_id()))
  WITH CHECK (organization_id = (SELECT public.get_auth_org_id()));

CREATE POLICY "Barber Delete Own Org Appointments" ON public.appointments
  FOR DELETE TO authenticated
  USING (organization_id = (SELECT public.get_auth_org_id()));


-- ------------------------------------------------------------------------------
-- 5. CORREÇÃO: Duplicate Index em appointments & Foreign Key Covering Indexes
-- ------------------------------------------------------------------------------
-- Remove índice duplicado em appointments
DROP INDEX IF EXISTS public.idx_appointments_user;

-- Índices de cobertura recomendados pelo Advisor para chaves estrangeiras
CREATE INDEX IF NOT EXISTS idx_appointments_service_id ON public.appointments(service_id);
CREATE INDEX IF NOT EXISTS idx_customer_subscriptions_plan_id ON public.customer_subscriptions(plan_id);
CREATE INDEX IF NOT EXISTS idx_schedules_user_id ON public.schedules(user_id);
CREATE INDEX IF NOT EXISTS idx_users_org_id ON public.users(organization_id);


-- ------------------------------------------------------------------------------
-- 6. CLUBE DE ASSINANTES: Identificação Automática no Site Público
-- Permite que quando o cliente digite seu WhatsApp ou seja reconhecido no site,
-- o sistema identifique se ele é assinante do clube, seu saldo e aplique o corte grátis.
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.verificar_assinatura_cliente(UUID, TEXT);
DROP FUNCTION IF EXISTS public.verificar_assinatura_cliente;

CREATE OR REPLACE FUNCTION public.verificar_assinatura_cliente(
  p_org_id UUID,
  p_phone TEXT
)
RETURNS TABLE (
  has_active_subscription BOOLEAN,
  subscription_id UUID,
  plan_name TEXT,
  client_name TEXT,
  cuts_used INT,
  cuts_total INT,
  cuts_remaining INT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT;
BEGIN
  v_clean_phone := regexp_replace(p_phone, '\D', '', 'g');

  IF length(v_clean_phone) < 8 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT 
    true AS has_active_subscription,
    cs.id AS subscription_id,
    mp.name AS plan_name,
    cs.client_name,
    cs.cuts_used,
    cs.cuts_total,
    GREATEST(0, cs.cuts_total - cs.cuts_used) AS cuts_remaining
  FROM public.customer_subscriptions cs
  JOIN public.membership_plans mp ON mp.id = cs.plan_id
  WHERE cs.organization_id = p_org_id
    AND cs.status = 'active'
    AND cs.cuts_used < cs.cuts_total
    AND (
      regexp_replace(cs.client_phone, '\D', '', 'g') = v_clean_phone
      OR regexp_replace(cs.client_phone, '\D', '', 'g') LIKE '%' || RIGHT(v_clean_phone, 8)
      OR v_clean_phone LIKE '%' || RIGHT(regexp_replace(cs.client_phone, '\D', '', 'g'), 8)
    )
  ORDER BY cs.created_at DESC
  LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.verificar_assinatura_cliente(UUID, TEXT) TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 7. CLUBE DE ASSINANTES: Débito Automático de 1 Corte no Agendamento VIP
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.debitar_corte_assinante(UUID, TEXT);
DROP FUNCTION IF EXISTS public.debitar_corte_assinante;

CREATE OR REPLACE FUNCTION public.debitar_corte_assinante(
  p_org_id UUID,
  p_phone TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT;
  v_sub_id UUID;
BEGIN
  v_clean_phone := regexp_replace(p_phone, '\D', '', 'g');

  IF length(v_clean_phone) < 8 THEN
    RETURN false;
  END IF;

  SELECT cs.id INTO v_sub_id
  FROM public.customer_subscriptions cs
  WHERE cs.organization_id = p_org_id
    AND cs.status = 'active'
    AND cs.cuts_used < cs.cuts_total
    AND (
      regexp_replace(cs.client_phone, '\D', '', 'g') = v_clean_phone
      OR regexp_replace(cs.client_phone, '\D', '', 'g') LIKE '%' || RIGHT(v_clean_phone, 8)
      OR v_clean_phone LIKE '%' || RIGHT(regexp_replace(cs.client_phone, '\D', '', 'g'), 8)
    )
  ORDER BY cs.created_at DESC
  LIMIT 1;

  IF v_sub_id IS NOT NULL THEN
    UPDATE public.customer_subscriptions
    SET cuts_used = cuts_used + 1,
        updated_at = NOW()
    WHERE id = v_sub_id;
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.debitar_corte_assinante(UUID, TEXT) TO anon, authenticated;
