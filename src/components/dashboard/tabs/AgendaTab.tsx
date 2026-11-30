import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  CalendarDays, 
  Wallet, 
  Clock, 
  CheckCircle2, 
  Trash2, 
  Plus, 
  User,
  Loader2, 
  Calendar as CalendarIcon, 
  Phone, 
  Scissors,
  MessageCircle,
  Crown,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  X
} from 'lucide-react';
import { DataService, getLocalDateString } from '@/src/lib/data-service';
import { OnboardingChecklist } from '../OnboardingChecklist';
import type { Appointment, Organization, Service, UserProfile, Schedule } from '@/src/types/database';

interface AgendaTabProps {
  organization: Organization;
  currentUser: UserProfile;
  onNavigateTab: (tab: 'services' | 'team' | 'hours' | 'settings') => void;
  onViewPublicPage: (slug: string) => void;
}

export function AgendaTab({ organization, currentUser, onNavigateTab, onViewPublicPage }: AgendaTabProps) {
  const isOwner = currentUser.role === 'owner' || currentUser.role === 'admin';
  const [selectedBarberFilter, setSelectedBarberFilter] = useState<string>(isOwner ? 'all' : currentUser.id);

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [team, setTeam] = useState<UserProfile[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString(new Date()));
  const [statusFilter, setStatusFilter] = useState<'confirmed' | 'completed' | 'cancelled'>('confirmed');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Registro de IDs excluídos para prevenir que o polling em tempo real restaure agendamentos deletados
  const deletedIdsRef = useRef<Set<string>>(new Set());

  // Form State para Encaixes Manuais
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newServiceId, setNewServiceId] = useState('');
  const [newBarberId, setNewBarberId] = useState(isOwner ? '' : currentUser.id);
  const [newTime, setNewTime] = useState('14:00');
  const [isCreating, setIsCreating] = useState(false);

  async function loadData() {
    try {
      const [apts, srvs, teamList, schedList] = await Promise.all([
        DataService.getAppointments(organization.id, selectedDate),
        DataService.getServices(organization.id),
        DataService.getTeam(organization.id),
        DataService.getSchedules(organization.id),
      ]);
      
      // Filtrar qualquer ID que tenha acabado de ser deletado pelo usuário
      const validApts = apts.filter(a => !deletedIdsRef.current.has(a.id));
      setAppointments(validApts);
      setServices(srvs);
      setTeam(teamList);
      setSchedules(schedList);
      if (srvs.length > 0 && !newServiceId) setNewServiceId(srvs[0].id);
      if (teamList.length > 0 && !newBarberId) setNewBarberId(teamList[0].id);
    } catch (e) {
      console.error('Erro ao carregar dados da agenda:', e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    loadData();

    // Sincronização automática em tempo real a cada 5s
    const interval = setInterval(loadData, 5000);

    return () => {
      clearInterval(interval);
    };
  }, [organization.id, selectedDate]);

  // Cálculo dos 7 Dias da Semana Selecionada
  const weekDays = useMemo(() => {
    const parts = selectedDate.split('-').map(Number);
    const curr = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    
    const dayOfWeek = curr.getDay(); // 0 = Dom, 1 = Seg...
    const diffToMonday = (dayOfWeek === 0 ? -6 : 1) - dayOfWeek;
    const monday = new Date(curr);
    monday.setDate(curr.getDate() + diffToMonday);

    const todayStr = getLocalDateString(new Date());
    const days = [];
    const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const dateStr = getLocalDateString(d);
      days.push({
        dateStr,
        dayName: dayNames[d.getDay()],
        dayNum: d.getDate(),
        monthName: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
        isToday: dateStr === todayStr,
        isSelected: dateStr === selectedDate,
        dateObj: d,
      });
    }
    return days;
  }, [selectedDate]);

  // Troca de Semana (Anterior / Próxima / Hoje)
  function handleNavigateWeek(direction: 'prev' | 'next' | 'today') {
    if (direction === 'today') {
      setSelectedDate(getLocalDateString(new Date()));
      return;
    }
    const parts = selectedDate.split('-').map(Number);
    const curr = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    const offset = direction === 'next' ? 7 : -7;
    curr.setDate(curr.getDate() + offset);
    setSelectedDate(getLocalDateString(curr));
  }

  // Filtragem de agendamentos por status e por barbeiro
  const filteredAppointments = useMemo(() => {
    return appointments
      .filter(a => a.status === statusFilter)
      .filter(a => {
        if (selectedBarberFilter === 'all') return true;
        return a.user_id === selectedBarberFilter;
      });
  }, [appointments, statusFilter, selectedBarberFilter]);

  // Métricas do dia (adaptadas ao filtro do barbeiro)
  const activeAppointments = useMemo(() => {
    return appointments
      .filter(a => a.status !== 'cancelled')
      .filter(a => {
        if (selectedBarberFilter === 'all') return true;
        return a.user_id === selectedBarberFilter;
      });
  }, [appointments, selectedBarberFilter]);

  const totalRevenue = activeAppointments.reduce((acc, a) => acc + (Number(a.price) || 0), 0);
  const totalCompleted = appointments
    .filter(a => a.status === 'completed')
    .filter(a => {
      if (selectedBarberFilter === 'all') return true;
      return a.user_id === selectedBarberFilter;
    }).length;

  async function handleStatusChange(id: string, newStatus: Appointment['status']) {
    setAppointments(prev => prev.map(a => a.id === id ? { ...a, status: newStatus } : a));
    await DataService.updateAppointmentStatus(id, newStatus, organization.id);
  }

  // Exclusão Imediata em 1 Clique (sem travas ou modais bloqueantes)
  async function handleDeleteAppointment(id: string) {
    deletedIdsRef.current.add(id);
    setAppointments(prev => prev.filter(a => a.id !== id));
    await DataService.deleteAppointment(id, organization.id);
  }

  async function handleCreateAppointment(e: React.FormEvent) {
    e.preventDefault();
    if (!newClientName || !newServiceId) return;

    setIsCreating(true);
    try {
      const srv = services.find(s => s.id === newServiceId);
      const duration = srv?.duration || 30;
      const [hours, mins] = newTime.split(':').map(Number);
      
      const start = new Date(`${selectedDate}T00:00:00`);
      start.setHours(hours, mins, 0, 0);
      const end = new Date(start.getTime() + duration * 60 * 1000);

      const barberId = newBarberId || (team.length > 0 ? team[0].id : 'owner-user');

      const created = await DataService.createAppointment({
        organization_id: organization.id,
        service_id: newServiceId,
        user_id: barberId,
        client_name: newClientName.trim(),
        client_phone: newClientPhone.trim(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        status: 'confirmed',
        price: srv?.price || 50,
      });

      setAppointments(prev => [created, ...prev]);
      setIsModalOpen(false);
      setNewClientName('');
      setNewClientPhone('');
    } catch (err) {
      console.error('Erro ao criar agendamento:', err);
    } finally {
      setIsCreating(false);
    }
  }

  const weekRangeLabel = useMemo(() => {
    if (weekDays.length < 7) return '';
    const first = weekDays[0];
    const last = weekDays[6];
    return `${first.dayNum} de ${first.monthName} a ${last.dayNum} de ${last.monthName}`;
  }, [weekDays]);

  return (
    <div className="space-y-6 max-w-full overflow-hidden">
      
      {/* Guia / Barra Oficial da Barbearia */}
      <OnboardingChecklist 
        organization={organization}
        services={services}
        team={team}
        schedules={schedules}
        onNavigateTab={onNavigateTab}
        onViewPublicPage={onViewPublicPage}
      />

      {/* Header da Agenda e Ações */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 max-w-full">
        {/* Linha Superior no Mobile: Título + Botão de Encaixe */}
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-xl font-bold text-white tracking-tight truncate">
              Agenda de Atendimentos
            </h2>
            <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
              Controle horários marcados e faturamento em tempo real.
            </p>
          </div>

          {/* Botão Novo Encaixe visível no topo no mobile para nunca colidir */}
          <button
            onClick={() => setIsModalOpen(true)}
            className="md:hidden flex items-center justify-center gap-1.5 bg-white text-zinc-950 hover:bg-zinc-200 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-sm shrink-0 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 text-zinc-950 stroke-[2.5]" />
            <span>Novo Encaixe</span>
          </button>
        </div>

        {/* Linha de Controles de Filtros e Botão no Desktop */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
          <div className={`grid ${team.length > 0 ? 'grid-cols-2' : 'grid-cols-1'} gap-2 w-full sm:w-auto`}>
            {/* Seletor de Barbeiro / Equipe */}
            {team.length > 0 && (
              <div className="relative w-full sm:w-48 min-w-0">
                <select
                  value={selectedBarberFilter}
                  onChange={(e) => setSelectedBarberFilter(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-700 truncate"
                >
                  <option value="all">💈 Todos Barbeiros ({appointments.length})</option>
                  {!isOwner && (
                    <option value={currentUser.id}>⭐ Meus Agendamentos ({appointments.filter(a => a.user_id === currentUser.id).length})</option>
                  )}
                  {team.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.id === currentUser.id ? `⭐ ${t.full_name} (Você)` : t.full_name} ({appointments.filter(a => a.user_id === t.id).length})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Seletor de Data Calendário Nativo */}
            <div className="relative w-full sm:w-40 min-w-0">
              <CalendarIcon className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input 
                type="date" 
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-2 py-2 text-xs text-white focus:outline-none focus:border-zinc-700 min-w-0"
              />
            </div>
          </div>

          {/* Botão Novo Encaixe visível no desktop */}
          <button
            onClick={() => setIsModalOpen(true)}
            className="hidden md:flex items-center justify-center gap-1.5 bg-white text-zinc-950 hover:bg-zinc-200 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm shrink-0 active:scale-95"
          >
            <Plus className="w-4 h-4 text-zinc-950 stroke-[2.5]" />
            <span>Novo Encaixe</span>
          </button>
        </div>
      </div>

      {/* FILTRO POR SEMANAS (CALENDÁRIO SEMANAL DINÂMICO) */}
      <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-3 sm:p-4 space-y-3 shadow-sm max-w-full overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="text-[11px] sm:text-xs font-bold text-white uppercase tracking-wider shrink-0">Filtro Semanal</span>
            <span className="text-[10px] sm:text-xs text-zinc-400 truncate">({weekRangeLabel})</span>
          </div>

          {/* Controles de Navegação da Semana */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => handleNavigateWeek('prev')}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors"
              title="Semana Anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleNavigateWeek('today')}
              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold text-zinc-300 hover:text-white transition-colors"
            >
              Hoje
            </button>
            <button
              onClick={() => handleNavigateWeek('next')}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors"
              title="Próxima Semana"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 7 Dias da Semana em Cards Clicáveis */}
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {weekDays.map((d) => (
            <button
              key={d.dateStr}
              onClick={() => setSelectedDate(d.dateStr)}
              className={`py-2 px-1 sm:px-2 rounded-xl text-center transition-all duration-200 border flex flex-col items-center justify-center relative
                ${d.isSelected 
                  ? 'bg-white text-zinc-950 font-bold border-white shadow-lg scale-[1.02]' 
                  : d.isToday
                    ? 'bg-zinc-800/90 border-emerald-500/50 text-white hover:bg-zinc-800'
                    : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-white'
                }`}
            >
              <span className={`text-[9px] sm:text-[10px] font-bold uppercase block leading-tight ${d.isSelected ? 'text-zinc-950' : d.isToday ? 'text-emerald-400' : 'text-zinc-500'}`}>
                {d.dayName}
              </span>
              <span className="text-xs sm:text-base font-bold block mt-0.5 leading-tight">
                {d.dayNum}
              </span>
              {d.isToday && !d.isSelected && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute bottom-1" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Cards de Métricas do Dia */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">Agendamentos</span>
            <span className="text-xl font-bold text-white">{activeAppointments.length}</span>
          </div>
        </div>

        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">Faturamento Previsto</span>
            <span className="text-xl font-bold text-emerald-400">R$ {totalRevenue.toFixed(2)}</span>
          </div>
        </div>

        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-zinc-300" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">Atendimentos Concluídos</span>
            <span className="text-xl font-bold text-white">{totalCompleted} / {appointments.length}</span>
          </div>
        </div>
      </div>

      {/* Lista de Agendamentos com Filtro de Status */}
      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 sm:p-6 space-y-4 max-w-full overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-zinc-800/60">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-zinc-400" /> Horários do Dia
            </h3>
            <span className="text-xs text-zinc-400">
              {new Date(`${selectedDate}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
            </span>
          </div>

          {/* 3 Abas de Status: Agendados, Concluídos e Cancelados */}
          <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs overflow-x-auto max-w-full scrollbar-none">
            <button
              onClick={() => setStatusFilter('confirmed')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                statusFilter === 'confirmed' 
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Agendados ({appointments.filter(a => a.status === 'confirmed').length})
            </button>
            <button
              onClick={() => setStatusFilter('completed')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                statusFilter === 'completed' 
                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' 
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Concluídos ({appointments.filter(a => a.status === 'completed').length})
            </button>
            <button
              onClick={() => setStatusFilter('cancelled')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                statusFilter === 'cancelled' 
                  ? 'bg-red-500/20 text-red-300 border border-red-500/30' 
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Cancelados ({appointments.filter(a => a.status === 'cancelled').length})
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-zinc-500 flex flex-col items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-zinc-400 mb-2" />
            <p className="text-xs">Carregando agendamentos...</p>
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-zinc-800/80 rounded-xl p-6">
            <Clock className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
            <p className="text-xs font-semibold text-zinc-300">
              {statusFilter === 'confirmed' && 'Nenhum cliente com horário agendado para este dia.'}
              {statusFilter === 'completed' && 'Nenhum atendimento concluído registrado nesta data.'}
              {statusFilter === 'cancelled' && 'Nenhum agendamento cancelado nesta data.'}
            </p>
            <p className="text-[11px] text-zinc-500 mt-1">Os clientes que agendarem pelo site oficial aparecerão automaticamente aqui.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAppointments.map((apt) => {
              const startDate = new Date(apt.start_time);
              const timeFormatted = !isNaN(startDate.getTime()) 
                ? startDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) 
                : '--:--';

              const serviceName = apt.service?.name || 'Corte Barbearia';
              const serviceDuration = apt.service?.duration || 30;
              const barberName = apt.barber?.full_name || 'Profissional';

              const cleanPhone = (apt.client_phone || '').replace(/\D/g, '');
              const reminderText = `Fala ${apt.client_name}! Passando para lembrar do seu corte hoje às ${timeFormatted} na ${organization.name}. Te esperamos lá! ✂️`;
              const whatsappReminderUrl = cleanPhone 
                ? `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(reminderText)}`
                : `https://wa.me/?text=${encodeURIComponent(reminderText)}`;

              return (
                <div 
                  key={apt.id}
                  className={`p-3.5 sm:p-4 rounded-xl border transition-all ${
                    apt.status === 'completed'
                      ? 'bg-zinc-950/40 border-zinc-800/60 opacity-75'
                      : apt.status === 'cancelled'
                        ? 'bg-red-950/10 border-red-900/20 opacity-60'
                        : 'bg-zinc-900/70 border-zinc-800 shadow-sm'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* Horário e Dados do Cliente */}
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-zinc-800/80 border border-zinc-700 flex flex-col items-center justify-center shrink-0">
                        <span className="text-xs font-bold text-emerald-400 leading-none">{timeFormatted}</span>
                        <span className="text-[9px] text-zinc-400 mt-0.5">R$ {Number(apt.price).toFixed(0)}</span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                          <h4 className="font-bold text-xs sm:text-sm text-white truncate">
                            {apt.client_name || 'Cliente (Sem Nome)'}
                          </h4>
                          
                          {apt.is_subscription && (
                            <span className="text-[9px] sm:text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                              <Crown className="w-2.5 h-2.5 text-amber-400" /> VIP
                            </span>
                          )}

                          <span className={`text-[9px] sm:text-[10px] px-2 py-0.5 rounded-full font-semibold capitalize ${
                            apt.status === 'confirmed' 
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                              : apt.status === 'completed'
                                ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                                : 'bg-red-500/10 text-red-400 border border-red-500/20'
                          }`}>
                            {apt.status === 'confirmed' ? 'Confirmado' : apt.status === 'completed' ? 'Concluído' : 'Cancelado'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-3 text-[11px] sm:text-xs text-zinc-400 mt-1 flex-wrap">
                          <span className="flex items-center gap-1">
                            <Scissors className="w-3 h-3 text-zinc-500" /> {serviceName} ({serviceDuration} min)
                          </span>
                          <span className="text-zinc-600">•</span>
                          <span className="flex items-center gap-1">
                            <User className="w-3 h-3 text-zinc-500" /> {barberName}
                            {apt.user_id === currentUser.id && (
                              <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.2 rounded-full font-bold ml-1">Seu</span>
                            )}
                          </span>
                          <span className="text-zinc-600">•</span>
                          <span className="flex items-center gap-1 text-zinc-400 font-mono">
                            <Phone className="w-3 h-3 text-zinc-500" /> {apt.client_phone || 'Sem WhatsApp'}
                          </span>
                        </div>

                        {/* Serviços Adicionais (Barba, Sobrancelha, etc.) */}
                        {Array.isArray(apt.additional_services) && apt.additional_services.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                            {apt.additional_services.map((as, asIdx) => (
                              <span key={asIdx} className="text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 px-2 py-0.5 rounded-lg flex items-center gap-1 font-semibold">
                                <Scissors className="w-2.5 h-2.5 text-emerald-400" />
                                + {as.name} ({as.duration}m)
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Produtos da Barbearia Solicitados no Agendamento */}
                        {Array.isArray(apt.products) && apt.products.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-2">
                            {apt.products.map((p, pIdx) => (
                              <span key={pIdx} className="text-[10px] bg-purple-500/15 text-purple-300 border border-purple-500/25 px-2 py-0.5 rounded-lg flex items-center gap-1 font-semibold">
                                <ShoppingBag className="w-3 h-3 text-purple-400" />
                                {p.quantity}x {p.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Botões de Ação Direta Mobile-First (Zona de Toque Confortável) */}
                    <div className="flex items-center gap-2 self-stretch sm:self-center justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-800/80 shrink-0">
                      {/* Botão de Lembrete no WhatsApp */}
                      {apt.status === 'confirmed' && cleanPhone && (
                        <a 
                          href={whatsappReminderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Enviar lembrete no WhatsApp do cliente"
                          className="h-11 px-3 sm:px-2.5 hover:bg-emerald-500/20 text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl transition-all flex items-center justify-center gap-1.5 text-xs font-semibold active:scale-95"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span className="sm:hidden">WhatsApp</span>
                        </a>
                      )}

                      {/* Botão de Concluir Atendimento */}
                      {apt.status === 'confirmed' && (
                        <button 
                          onClick={() => handleStatusChange(apt.id, 'completed')}
                          title="Marcar como atendido / concluído"
                          className="h-11 px-3 sm:px-2.5 hover:bg-emerald-500/10 text-zinc-300 hover:text-emerald-400 bg-zinc-800/60 rounded-xl transition-all border border-zinc-700/60 flex items-center justify-center gap-1.5 text-xs font-semibold active:scale-95"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          <span className="sm:hidden">Concluir</span>
                        </button>
                      )}

                      {/* Botão de Excluir Registro em 1 Clique (Lixeira Direta) */}
                      <button 
                        onClick={() => handleDeleteAppointment(apt.id)}
                        title="Excluir agendamento (libera o horário)"
                        className="h-11 w-11 sm:w-auto sm:px-2.5 hover:bg-red-500/10 text-zinc-400 hover:text-red-400 bg-zinc-800/30 rounded-xl transition-all border border-zinc-800 flex items-center justify-center active:scale-95"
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

      {/* Modal de Novo Agendamento Manual (Bottom Sheet no Mobile) */}
      {isModalOpen && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto overflow-x-hidden animate-in fade-in duration-200"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-zinc-900 border-t sm:border border-zinc-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="w-12 h-1.5 bg-zinc-700 rounded-full mx-auto mb-2 sm:hidden shrink-0" />
            
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
              <h3 className="text-base sm:text-lg font-bold text-white">Criar Agendamento Manual</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleCreateAppointment} className="space-y-3.5">
              <div>
                <label className="text-xs text-zinc-400 font-medium block mb-1">Nome do Cliente *</label>
                <input 
                  type="text" 
                  required
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="Ex: Carlos Santana"
                  autoComplete="name"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label className="text-xs text-zinc-400 font-medium block mb-1">WhatsApp / Telefone</label>
                <input 
                  type="tel" 
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  inputMode="tel"
                  autoComplete="tel"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1">Serviço</label>
                  <select 
                    value={newServiceId}
                    onChange={(e) => setNewServiceId(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-xs text-white focus:outline-none focus:border-zinc-500"
                  >
                    {services.map(s => (
                      <option key={s.id} value={s.id}>{s.name} (R$ {Number(s.price).toFixed(2)})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1">Profissional</label>
                  <select 
                    value={newBarberId}
                    onChange={(e) => setNewBarberId(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-xs text-white focus:outline-none focus:border-zinc-500"
                  >
                    {team.map(t => (
                      <option key={t.id} value={t.id}>{t.full_name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-zinc-400 font-medium block mb-1">Horário do Atendimento</label>
                <input 
                  type="time" 
                  required
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 min-h-[48px] text-base sm:text-sm text-white focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-3 border-t border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full sm:flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm font-semibold min-h-[48px] rounded-xl transition-all active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="w-full sm:flex-1 bg-white text-zinc-950 hover:bg-zinc-200 font-bold text-sm min-h-[48px] rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 active:scale-95"
                >
                  {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Agendar Horário
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
