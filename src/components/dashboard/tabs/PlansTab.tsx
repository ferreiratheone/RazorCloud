import React, { useState, useEffect } from 'react';
import { 
  Crown, 
  Plus, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  Users, 
  Sparkles, 
  Wallet, 
  Calendar, 
  Phone, 
  MessageCircle, 
  Loader2, 
  CheckCircle2, 
  AlertCircle,
  RefreshCw,
  Minus,
  Scissors,
  Image as ImageIcon,
  Upload
} from 'lucide-react';
import { DataService } from '@/src/lib/data-service';
import type { Organization, MembershipPlan, CustomerSubscription, SubscriptionLead, UserProfile } from '@/src/types/database';

interface PlansTabProps {
  organization: Organization;
  onUpdateOrg: (org: Organization) => void;
  currentUser?: UserProfile;
}

export function PlansTab({ organization, onUpdateOrg, currentUser }: PlansTabProps) {
  const isOwner = !currentUser || currentUser.role === 'owner' || currentUser.role === 'admin';
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<CustomerSubscription[]>([]);
  const [leads, setLeads] = useState<SubscriptionLead[]>([]);
  const [pendingLeadId, setPendingLeadId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Estados de Modais
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);

  // Form State Plano
  const [planName, setPlanName] = useState('');
  const [planDesc, setPlanDesc] = useState('');
  const [planPrice, setPlanPrice] = useState('70.00');
  const [planCuts, setPlanCuts] = useState('2');

  // Form State Assinante
  const [subClientName, setSubClientName] = useState('');
  const [subClientPhone, setSubClientPhone] = useState('');

  const formatPhoneBR = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 11);
    if (!digits) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
  };
  const [subPlanId, setSubPlanId] = useState('');
  const [subRenewalDate, setSubRenewalDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingPlans, setIsTogglingPlans] = useState(false);

  // Banner do Anúncio do Clube VIP
  const [clubBannerUrl, setClubBannerUrl] = useState(organization.club_banner_url || '');
  const [isSavingBanner, setIsSavingBanner] = useState(false);
  const [bannerSavedMsg, setBannerSavedMsg] = useState(false);

  useEffect(() => {
    setClubBannerUrl(organization.club_banner_url || '');
  }, [organization.club_banner_url]);

  function compressBannerImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 1000;
          let width = img.width;
          let height = img.height;
          if (width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          } else {
            resolve(e.target?.result as string);
          }
        };
        img.onerror = () => reject(new Error('Erro ao carregar imagem.'));
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleBannerFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressBannerImage(file);
      setClubBannerUrl(compressed);
      setIsSavingBanner(true);
      const updated = await DataService.updateOrganization({
        id: organization.id,
        club_banner_url: compressed,
      });
      onUpdateOrg(updated);
      setBannerSavedMsg(true);
      setTimeout(() => setBannerSavedMsg(false), 3000);
    } catch (err) {
      console.error('Erro ao subir imagem do anúncio:', err);
    } finally {
      setIsSavingBanner(false);
    }
  }

  async function handleSaveBannerUrl(urlToSave: string) {
    setIsSavingBanner(true);
    try {
      const updated = await DataService.updateOrganization({
        id: organization.id,
        club_banner_url: urlToSave.trim(),
      });
      onUpdateOrg(updated);
      setBannerSavedMsg(true);
      setTimeout(() => setBannerSavedMsg(false), 3000);
    } catch (err) {
      console.error('Erro ao salvar banner:', err);
    } finally {
      setIsSavingBanner(false);
    }
  }

  async function loadData() {
    setLoading(true);
    try {
      const [plansList, subsList, leadsList] = await Promise.all([
        DataService.getPlans(organization.id),
        DataService.getSubscriptions(organization.id),
        DataService.getSubscriptionLeads(organization.id),
      ]);
      setPlans(plansList);
      setSubscriptions(subsList);
      setLeads(leadsList);
      if (plansList.length > 0 && !subPlanId) {
        setSubPlanId(plansList[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  function handleApproveLead(lead: SubscriptionLead) {
    setPendingLeadId(lead.id);
    setSubClientName(lead.client_name);
    setSubClientPhone(formatPhoneBR(lead.client_phone));
    if (lead.plan_id && plans.some(p => p.id === lead.plan_id)) {
      setSubPlanId(lead.plan_id);
    } else if (plans.length > 0) {
      setSubPlanId(plans[0].id);
    }
    const d = new Date();
    d.setDate(d.getDate() + 30);
    setSubRenewalDate(d.toISOString().split('T')[0]);
    setIsSubModalOpen(true);
  }

  async function handleDismissLead(leadId: string) {
    await DataService.removeSubscriptionLead(organization.id, leadId);
    setLeads(prev => prev.filter(l => l.id !== leadId));
  }

  useEffect(() => {
    loadData();
  }, [organization.id]);

  // Alternar se a barbearia trabalha ou não com planos
  async function handleTogglePlansEnabled() {
    if (isTogglingPlans) return;
    setIsTogglingPlans(true);
    try {
      const newVal = !(organization.plans_enabled ?? true);
      const updated = await DataService.updateOrganization({
        id: organization.id,
        plans_enabled: newVal,
      });
      onUpdateOrg(updated);
    } catch (e) {
      console.error('Erro ao alternar módulo de planos:', e);
    } finally {
      setIsTogglingPlans(false);
    }
  }

  // Métricas
  const activeSubs = subscriptions.filter(s => s.status === 'active');
  const totalMRR = activeSubs.reduce((acc, s) => {
    const plan = plans.find(p => p.id === s.plan_id);
    return acc + (plan?.price || 0);
  }, 0);
  const totalCutsUsed = activeSubs.reduce((acc, s) => acc + s.cuts_used, 0);

  // --- Ações de Planos ---
  function handleOpenCreatePlan() {
    setEditingPlan(null);
    setPlanName('');
    setPlanDesc('');
    setPlanPrice('80.00');
    setPlanCuts('2');
    setIsPlanModalOpen(true);
  }

  function handleOpenEditPlan(p: MembershipPlan) {
    setEditingPlan(p);
    setPlanName(p.name);
    setPlanDesc(p.description || '');
    setPlanPrice(String(p.price));
    setPlanCuts(String(p.cuts_per_month));
    setIsPlanModalOpen(true);
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!planName.trim()) return;

    setIsSaving(true);
    try {
      const priceNum = parseFloat(planPrice) || 0;
      const cutsNum = parseInt(planCuts) || 2;

      if (editingPlan) {
        await DataService.updatePlan(editingPlan.id, {
          name: planName.trim(),
          description: planDesc.trim() || undefined,
          price: priceNum,
          cuts_per_month: cutsNum,
        }, organization.id);
      } else {
        await DataService.createPlan({
          organization_id: organization.id,
          name: planName.trim(),
          description: planDesc.trim() || undefined,
          price: priceNum,
          cuts_per_month: cutsNum,
          active: true,
        });
      }

      setIsPlanModalOpen(false);
      await loadData();
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeletePlan(id: string) {
    if (!confirm('Deseja excluir este plano de assinatura?')) return;
    await DataService.deletePlan(id, organization.id);
    await loadData();
  }

  // --- Ações de Assinantes ---
  function handleOpenCreateSub() {
    if (plans.length === 0) {
      alert('Cadastre primeiro um plano mensal antes de adicionar assinantes.');
      handleOpenCreatePlan();
      return;
    }
    setPendingLeadId(null);
    setSubClientName('');
    setSubClientPhone('');
    setSubPlanId(plans[0].id);
    const d = new Date();
    d.setDate(d.getDate() + 30);
    setSubRenewalDate(d.toISOString().split('T')[0]);
    setIsSubModalOpen(true);
  }

  async function handleSaveSub(e: React.FormEvent) {
    e.preventDefault();
    if (!subClientName.trim() || !subClientPhone.trim() || !subPlanId) return;

    setIsSaving(true);
    try {
      const chosenPlan = plans.find(p => p.id === subPlanId);
      const cutsTotal = chosenPlan?.cuts_per_month || 2;

      await DataService.createSubscription({
        organization_id: organization.id,
        plan_id: subPlanId,
        client_name: subClientName.trim(),
        client_phone: subClientPhone.trim(),
        cuts_used: 0,
        cuts_total: cutsTotal,
        renewal_date: subRenewalDate,
        status: 'active',
      });

      if (pendingLeadId) {
        await DataService.removeSubscriptionLead(organization.id, pendingLeadId, 'approved');
        setPendingLeadId(null);
      }

      setIsSubModalOpen(false);
      await loadData();
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAdjustCuts(sub: CustomerSubscription, delta: number) {
    const newUsed = Math.max(0, sub.cuts_used + delta);
    await DataService.updateSubscription(sub.id, { cuts_used: newUsed }, organization.id);
    setSubscriptions(prev => prev.map(s => s.id === sub.id ? { ...s, cuts_used: newUsed } : s));
  }

  async function handleRenewSubscription(sub: CustomerSubscription) {
    const nextMonth = new Date();
    nextMonth.setDate(nextMonth.getDate() + 30);
    const nextDate = nextMonth.toISOString().split('T')[0];

    await DataService.updateSubscription(sub.id, {
      cuts_used: 0,
      renewal_date: nextDate,
      status: 'active',
    }, organization.id);

    setSubscriptions(prev => prev.map(s => s.id === sub.id ? { ...s, cuts_used: 0, renewal_date: nextDate, status: 'active' } : s));
  }

  async function handleDeleteSubscription(id: string) {
    if (!confirm('Deseja realmente remover este assinante?')) return;
    await DataService.deleteSubscription(id, organization.id);
    setSubscriptions(prev => prev.filter(s => s.id !== id));
  }

  const isPlansEnabled = organization.plans_enabled ?? true;

  return (
    <div className="space-y-6">
      {/* Header com Toggle do Módulo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" /> Planos Mensais & Clube VIP
          </h2>
          <p className="text-xs text-zinc-400">
            Fidelize seus clientes com planos recorrentes de cortes e garanta receita fixa todo mês.
          </p>
        </div>

        {/* Chave Liga/Desliga ou Status */}
        {isOwner ? (
          <div className="flex items-center gap-3 bg-zinc-900/70 border border-zinc-800 px-4 py-2.5 rounded-2xl">
            <span className="text-xs font-medium text-zinc-300">
              {isPlansEnabled ? 'Clube de Planos Ativo' : 'Clube Desativado'}
            </span>
            <button
              onClick={handleTogglePlansEnabled}
              disabled={isTogglingPlans}
              className={`w-11 h-6 rounded-full transition-colors relative flex items-center p-0.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                isPlansEnabled ? 'bg-amber-500' : 'bg-zinc-700'
              }`}
            >
              <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
                isPlansEnabled ? 'translate-x-5' : 'translate-x-0'
              }`} />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 bg-zinc-900/70 border border-zinc-800 px-3.5 py-2 rounded-2xl">
            <Crown className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-semibold text-emerald-400">
              {isPlansEnabled ? 'Clube Ativo no Salão' : 'Clube Desativado'}
            </span>
          </div>
        )}
      </div>

      {/* Cards de Métricas do Clube VIP */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">Assinantes Ativos</span>
            <span className="text-xl font-bold text-white">{activeSubs.length} clientes</span>
          </div>
        </div>

        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">Receita Mensal Recorrente</span>
            <span className="text-xl font-bold text-emerald-400">R$ {totalMRR.toFixed(2)}/mês</span>
          </div>
        </div>

        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0">
            <Scissors className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">Cortes Utilizados no Mês</span>
            <span className="text-xl font-bold text-white">{totalCutsUsed} cortes</span>
          </div>
        </div>
      </div>

      {/* Seção 1: Catálogo de Planos */}
      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" /> Opções de Planos Disponíveis
            </h3>
            <p className="text-xs text-zinc-400">Defina os valores e quantos cortes cada plano oferece no mês.</p>
          </div>

          <button
            onClick={handleOpenCreatePlan}
            className="bg-white text-zinc-950 hover:bg-zinc-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" /> Criar Novo Plano
          </button>
        </div>

        {plans.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-zinc-800 rounded-2xl p-6 bg-zinc-950/40">
            <Crown className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-white">Nenhum plano mensal cadastrado</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              Crie planos de assinatura (ex: Quinzenal, VIP Semanal) para garantir receita recorrente todo mês.
            </p>
            <button 
              onClick={handleOpenCreatePlan}
              className="mt-4 bg-white text-zinc-950 hover:bg-zinc-200 px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Criar Primeiro Plano
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {plans.map((p) => (
            <div 
              key={p.id}
              className="p-5 rounded-2xl bg-zinc-950 border border-zinc-800 hover:border-amber-500/40 transition-all space-y-3 relative group"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                    {p.cuts_per_month === 999 ? 'Ilimitado' : `${p.cuts_per_month} Cortes/Mês`}
                  </span>
                  <h4 className="font-bold text-base text-white mt-1.5">{p.name}</h4>
                </div>

                <div className="flex items-center gap-1">
                  <button 
                    onClick={() => handleOpenEditPlan(p)}
                    className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button 
                    onClick={() => handleDeletePlan(p.id)}
                    className="p-1.5 text-zinc-400 hover:text-red-400 rounded-lg hover:bg-zinc-800 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {p.description && (
                <p className="text-xs text-zinc-400 line-clamp-2">{p.description}</p>
              )}

              <div className="pt-2 border-t border-zinc-800/80 flex items-baseline justify-between">
                <span className="text-xs text-zinc-500">Valor da Mensalidade</span>
                <span className="text-lg font-bold text-emerald-400">
                  R$ {Number(p.price).toFixed(2)}<span className="text-xs text-zinc-500 font-normal">/mês</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Seção 1.5: Solicitações de Assinatura Recebidas do Site */}
      {leads.length > 0 && (
        <div className="bg-gradient-to-r from-amber-500/15 via-zinc-900 to-amber-950/20 border border-amber-500/40 rounded-2xl p-6 space-y-4 shadow-lg animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-400" />
                Novas Solicitações de Assinatura ({leads.length})
              </h3>
              <p className="text-xs text-zinc-300">
                Clientes que viram o anúncio no site e pediram para entrar no Clube VIP. Clique em "Cadastrar no Clube" para ativar o plano do cliente com 1 clique!
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadData}
                className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white transition-colors"
                title="Atualizar solicitações"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg shrink-0 w-fit">
                Aguardando Ativação
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {leads.map((lead) => {
              const cleanPhone = lead.client_phone.replace(/\D/g, '');
              const waUrl = cleanPhone 
                ? `https://wa.me/55${cleanPhone}?text=Ol%C3%A1%20${encodeURIComponent(lead.client_name)}!%20Recebi%20sua%20solicita%C3%A7%C3%A3o%20de%20assinatura%20do%20Clube%20VIP%20da%20${encodeURIComponent(organization.name)}!` 
                : null;

              return (
                <div key={lead.id} className="p-4 rounded-xl bg-zinc-950/90 border border-amber-500/30 hover:border-amber-500/60 transition-all flex flex-col justify-between gap-3 shadow-md">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-sm text-white block truncate">{lead.client_name}</span>
                      <button
                        type="button"
                        onClick={() => handleDismissLead(lead.id)}
                        className="text-zinc-500 hover:text-zinc-300 p-1 rounded-md transition-colors"
                        title="Dispensar solicitação"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-xs text-zinc-400 block mt-0.5">{lead.client_phone}</span>
                    {lead.plan_name && (
                      <span className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md font-semibold inline-block mt-2">
                        Plano: {lead.plan_name}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-zinc-800/80">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-emerald-400 hover:text-emerald-300 transition-colors"
                        title="Conversar no WhatsApp"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleApproveLead(lead)}
                      className="flex-1 bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" /> Cadastrar no Clube
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Seção 1.8: Imagem do Anúncio do Clube VIP (Visível no Site para quem não é assinante) */}
      {isOwner && (
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-400" />
                Anúncio do Clube no Site Público
              </h3>
              <p className="text-xs text-zinc-400">
                Quando um cliente que não é assinante clicar em "Identificar WhatsApp" por curiosidade e não tiver plano, esta imagem aparecerá perguntando se ele tem interesse em entrar para o clube.
              </p>
            </div>

            {bannerSavedMsg && (
              <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl flex items-center gap-1.5 shrink-0 w-fit">
                <CheckCircle2 className="w-3.5 h-3.5" /> Banner salvo no site!
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
            {/* Pré-visualização */}
            <div className="rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-950 relative min-h-[150px] flex items-center justify-center">
              {clubBannerUrl ? (
                <div className="w-full relative group">
                  <img
                    src={clubBannerUrl}
                    alt="Prévia do Anúncio do Clube VIP"
                    className="w-full h-48 object-contain bg-zinc-950"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-3 flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5" /> Clube VIP {organization.name}
                    </span>
                    <span className="text-[10px] font-black bg-amber-500 text-zinc-950 px-2.5 py-1 rounded-lg">
                      Quero Assinar →
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-5 text-center space-y-2 w-full bg-gradient-to-br from-amber-500/10 via-zinc-950 to-zinc-900">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
                    <Crown className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-amber-300">Anúncio Padrão Dourado Ativo</p>
                  <p className="text-[11px] text-zinc-400 max-w-xs mx-auto">
                    O site já mostra um banner VIP automático, ou você pode subir sua própria arte promocional ao lado.
                  </p>
                </div>
              )}
            </div>

            {/* Controles de Upload / URL */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer bg-amber-500 hover:bg-amber-400 text-zinc-950 px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-colors shadow-sm active:scale-95">
                  {isSavingBanner ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {clubBannerUrl ? 'Trocar Imagem do Anúncio' : 'Enviar Imagem do Anúncio'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleBannerFileUpload}
                    className="hidden"
                  />
                </label>

                {clubBannerUrl && (
                  <button
                    type="button"
                    disabled={isSavingBanner}
                    onClick={() => {
                      setClubBannerUrl('');
                      handleSaveBannerUrl('');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Usar Padrão
                  </button>
                )}
              </div>

              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Ou cole o link (URL) da imagem:</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={clubBannerUrl.startsWith('data:') ? '' : clubBannerUrl}
                    onChange={(e) => setClubBannerUrl(e.target.value)}
                    placeholder="https://exemplo.com/banner-clube-vip.jpg"
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                  />
                  <button
                    type="button"
                    disabled={isSavingBanner}
                    onClick={() => handleSaveBannerUrl(clubBannerUrl)}
                    className="px-3.5 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-bold transition-colors shrink-0 disabled:opacity-50"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Seção 2: Gestão de Assinantes Ativos */}
      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-zinc-400" /> Clientes Assinantes ({subscriptions.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Acompanhe o saldo de cortes utilizados e renovações de cada cliente do clube.
            </p>
          </div>

          <button
            onClick={handleOpenCreateSub}
            className="bg-amber-500 hover:bg-amber-400 text-zinc-950 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" /> Cadastrar Assinante
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-zinc-500 flex flex-col items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-zinc-400 mb-2" />
            <p className="text-xs">Carregando assinantes...</p>
          </div>
        ) : subscriptions.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-zinc-800 rounded-xl p-6">
            <Crown className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
            <p className="text-xs font-semibold text-zinc-300">Nenhum cliente assinante cadastrado ainda.</p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Clique no botão acima para adicionar seu primeiro cliente no plano mensal!</p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/60">
            {subscriptions.map((sub) => {
              const plan = plans.find(p => p.id === sub.plan_id);
              const remainingCuts = Math.max(0, sub.cuts_total - sub.cuts_used);
              const cleanPhone = sub.client_phone.replace(/\D/g, '');
              const whatsappUrl = cleanPhone 
                ? `https://wa.me/55${cleanPhone}?text=Ol%C3%A1%20${encodeURIComponent(sub.client_name)}!%20Passando%20da%20${encodeURIComponent(organization.name)}%20para%20lembrar%20que%20voc%C3%AA%20ainda%20tem%20${remainingCuts}%20corte(s)%20dispon%C3%ADveis%20no%20seu%20plano%20este%20m%C3%AAs!` 
                : null;

              return (
                <div key={sub.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-900/20 px-2 rounded-xl transition-colors">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center font-bold text-xs text-amber-400 shrink-0 mt-0.5">
                      {sub.client_name.substring(0, 2).toUpperCase()}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white">{sub.client_name}</span>
                        <span className="text-[10px] bg-zinc-800 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full font-bold">
                          {plan?.name || 'Plano VIP'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-zinc-400">
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-zinc-500" /> {sub.client_phone}
                        </span>
                        <span className="flex items-center gap-1 text-zinc-500">
                          <Calendar className="w-3 h-3" /> Vencimento: {new Date(sub.renewal_date).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Contador de Cortes & Controle */}
                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 border-t lg:border-t-0 border-zinc-800/60 pt-2 lg:pt-0">
                    <div className="flex items-center gap-3">
                      <div className="text-left lg:text-right">
                        <span className="text-xs font-bold text-white block">
                          {sub.cuts_used} de {sub.cuts_total} cortes usados
                        </span>
                        <span className="text-[11px] text-emerald-400 font-medium">
                          {remainingCuts} restantes
                        </span>
                      </div>

                      {/* Botões + / - Cortes */}
                      <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-0.5">
                        <button
                          onClick={() => handleAdjustCuts(sub, -1)}
                          title="Estornar 1 corte"
                          className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2 text-xs font-bold text-amber-400">{sub.cuts_used}</span>
                        <button
                          onClick={() => handleAdjustCuts(sub, 1)}
                          title="Debitar 1 corte realizado"
                          className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Ações Rápidas */}
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleRenewSubscription(sub)}
                        title="Renovar Ciclo (+30 dias e zerar cortes)"
                        className="flex items-center gap-1 text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1.5 rounded-lg transition-colors"
                      >
                        <RefreshCw className="w-3 h-3 text-emerald-400" /> Renovar
                      </button>

                      {whatsappUrl && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Falar no WhatsApp"
                          className="p-1.5 bg-emerald-600/10 text-emerald-400 hover:bg-emerald-600/20 border border-emerald-500/20 rounded-lg transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      )}

                      <button
                        onClick={() => handleDeleteSubscription(sub.id)}
                        title="Cancelar Assinante"
                        className="p-1.5 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-zinc-800 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Criar / Editar Plano (Bottom Sheet no Mobile) */}
      {isPlanModalOpen && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsPlanModalOpen(false);
          }}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto overflow-x-hidden animate-in fade-in duration-200"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-zinc-900 border-t sm:border border-zinc-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="w-12 h-1.5 bg-zinc-700 rounded-full mx-auto mb-2 sm:hidden shrink-0" />
            
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-400" />
                {editingPlan ? 'Editar Plano Mensal' : 'Novo Plano de Assinatura'}
              </h3>
              <button
                type="button"
                onClick={() => setIsPlanModalOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="space-y-4">
              <div>
                <label className="text-xs text-zinc-400 font-medium block mb-1">Nome do Plano *</label>
                <input 
                  type="text" 
                  required
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="Ex: Plano VIP Gold"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label className="text-xs text-zinc-400 font-medium block mb-1">Descrição / Benefícios</label>
                <textarea 
                  value={planDesc}
                  onChange={(e) => setPlanDesc(e.target.value)}
                  rows={2}
                  placeholder="Ex: 4 cortes de cabelo por mês + 10% de desconto em pomadas"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1">Valor Mensal (R$) *</label>
                  <input 
                    type="number" 
                    step="0.01"
                    required
                    value={planPrice}
                    onChange={(e) => setPlanPrice(e.target.value)}
                    placeholder="120.00"
                    inputMode="decimal"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-sm text-white focus:outline-none focus:border-zinc-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1">Cortes no Mês *</label>
                  <input 
                    type="number" 
                    required
                    value={planCuts}
                    onChange={(e) => setPlanCuts(e.target.value)}
                    placeholder="4"
                    inputMode="numeric"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-sm text-white focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-3 border-t border-zinc-800/80">
                <button 
                  type="button" 
                  onClick={() => setIsPlanModalOpen(false)}
                  className="w-full sm:flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm font-semibold min-h-[48px] rounded-xl transition-all active:scale-95"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  disabled={isSaving}
                  className="w-full sm:flex-1 bg-white text-zinc-950 hover:bg-zinc-200 text-sm font-bold min-h-[48px] rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Salvar Plano'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cadastrar Assinante (Bottom Sheet no Mobile) */}
      {isSubModalOpen && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSubModalOpen(false);
          }}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto overflow-x-hidden animate-in fade-in duration-200"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-zinc-900 border-t sm:border border-zinc-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="w-12 h-1.5 bg-zinc-700 rounded-full mx-auto mb-2 sm:hidden shrink-0" />
            
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-400" />
                Cadastrar Novo Assinante VIP
              </h3>
              <button
                type="button"
                onClick={() => setIsSubModalOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSub} className="space-y-4">
              <div>
                <label className="text-xs text-zinc-400 font-medium block mb-1">Nome do Cliente *</label>
                <input 
                  type="text" 
                  required
                  value={subClientName}
                  onChange={(e) => setSubClientName(e.target.value)}
                  placeholder="Ex: Carlos Silva"
                  autoComplete="name"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label className="text-xs text-zinc-400 font-medium block mb-1">WhatsApp / Telefone *</label>
                <input 
                  type="tel" 
                  required
                  value={subClientPhone}
                  onChange={(e) => setSubClientPhone(formatPhoneBR(e.target.value))}
                  placeholder="(19) 99999-9999"
                  inputMode="tel"
                  autoComplete="tel"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                />
                <span className="text-[10px] text-zinc-500 mt-1 block">
                  O cliente usará este telefone para ter o desconto automático de assinante na hora de agendar.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1">Plano Escolhido *</label>
                  <select 
                    value={subPlanId}
                    onChange={(e) => setSubPlanId(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-xs text-white focus:outline-none focus:border-zinc-500"
                  >
                    {plans.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} (R$ {Number(p.price).toFixed(2)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1">Data de Renovação</label>
                  <input 
                    type="date"
                    required
                    value={subRenewalDate}
                    onChange={(e) => setSubRenewalDate(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-xs text-white focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-3 border-t border-zinc-800/80">
                <button 
                  type="button" 
                  onClick={() => setIsSubModalOpen(false)}
                  className="w-full sm:flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm font-semibold min-h-[48px] rounded-xl transition-all active:scale-95"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  disabled={isSaving}
                  className="w-full sm:flex-1 bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-bold min-h-[48px] rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Cadastrar Assinante'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
