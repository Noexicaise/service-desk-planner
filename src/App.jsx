import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Activity, AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, Check, ChevronDown, CircleHelp, Cloud, Download, LogIn, LogOut, Menu, Plus, RefreshCw, ShieldCheck, Users, X } from 'lucide-react';
import seed from '../data/seed-2027.json';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnon = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnon ? createClient(supabaseUrl, supabaseAnon) : null;
const codes = seed.assignment_codes;
const roleNames = { HELPDESK: 'Helpdesk', AMG: 'AMG', null: 'À définir' };
const codeClass = code => `code-${String(code || 'none').toLowerCase()}`;
const parseDate = s => new Date(`${s}T12:00:00`);
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const mondayOf = d => { const x = new Date(d); x.setHours(12,0,0,0); x.setDate(x.getDate() - ((x.getDay()+6)%7)); return x; };
const addDays = (d,n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };
const fmt = d => new Intl.DateTimeFormat('fr-BE',{weekday:'short',day:'2-digit',month:'2-digit'}).format(d);
const weekNo = d => { const x=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())); x.setUTCDate(x.getUTCDate()+4-(x.getUTCDay()||7)); const y=new Date(Date.UTC(x.getUTCFullYear(),0,1)); return Math.ceil((((x-y)/86400000)+1)/7); };

function initialState() {
  const saved = localStorage.getItem('sdp-demo-state');
  if (saved) { try { return JSON.parse(saved); } catch {} }
  return { technicians: seed.technicians.map((t,i)=>({...t,id:`demo-${i+1}`})), assignments: seed.assignments.map((a,i)=>({...a,id:`a-${i}`})), holidays: seed.holidays };
}

export default function App() {
  const [data,setData] = useState(initialState);
  const [week,setWeek] = useState(mondayOf(new Date(2027,0,4)));
  const [selected,setSelected] = useState('demo-19');
  const [view,setView] = useState('planning');
  const [filterRole,setFilterRole] = useState('ALL');
  const [message,setMessage] = useState('');
  const [user,setUser] = useState(null);
  const [profile,setProfile] = useState(null);
  const [coverageRules,setCoverageRules] = useState({HELPDESK:{am:2,pm:1},AMG:{am:null,pm:null}});
  const [authLoading,setAuthLoading] = useState(false);
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [showLogin,setShowLogin] = useState(false);
  const [cloudLoading,setCloudLoading] = useState(false);
  const [month,setMonth] = useState(new Date(2027,0,1));

  const activeTech = data.technicians.find(t=>t.id===selected) || data.technicians[0];
  const days = Array.from({length:5},(_,i)=>addDays(week,i));
  const assignmentsByKey = useMemo(()=>new Map(data.assignments.map(a=>[`${a.technician_id || a.technician_name}|${a.date}`,a])),[data.assignments]);
  const getAssignment = (tech,date) => assignmentsByKey.get(`${tech.id}|${iso(date)}`) || assignmentsByKey.get(`${tech.name}|${iso(date)}`);
  const roles = ['HELPDESK','AMG'];

  useEffect(()=>{ if(!supabase) localStorage.setItem('sdp-demo-state',JSON.stringify(data)); },[data]);
  useEffect(()=>{
    if(!supabase) return;
    supabase.auth.getSession().then(({data:{session}})=>setUser(session?.user || null));
    const {data:listener}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user || null));
    return ()=>listener.subscription.unsubscribe();
  },[]);

  async function loadCloud() {
    if(!supabase || !user) return;
    setCloudLoading(true); setMessage('');
    const [{data:techs,error:e1},{data:assign,error:e2},{data:hol,error:e3},{data:prof,error:e4},{data:rulesData,error:e5}] = await Promise.all([
      supabase.from('technicians').select('*').eq('active',true).order('name'),
      supabase.from('assignments').select('*, technicians(name)').gte('date','2027-01-01').lte('date','2027-12-31'),
      supabase.from('holidays').select('date').eq('year',2027),
      supabase.from('profiles').select('technician_id,app_role').eq('user_id',user.id).maybeSingle(),
      supabase.from('coverage_rules').select('role,min_am,min_pm').eq('year',2027)
    ]);
    if(e1||e2||e3||e4||e5) setMessage(`Synchronisation impossible : ${(e1||e2||e3||e4||e5).message}`);
    else {
      const mapped = (assign||[]).map(a=>({...a,technician_id:a.technician_id,technician_name:a.technicians?.name}));
      setData({technicians:techs||[],assignments:mapped,holidays:(hol||[]).map(h=>h.date)});
      setProfile(prof||null);
      if(rulesData?.length) setCoverageRules(Object.fromEntries(rulesData.map(r=>[r.role,{am:r.min_am,pm:r.min_pm}])));
      if(prof?.technician_id) setSelected(prof.technician_id);
      else if(techs?.length && !techs.some(t=>t.id===selected)) setSelected(techs[0].id);
      setMessage(prof?.technician_id ? 'Données synchronisées avec Supabase.' : 'Compte connecté : associez ce compte à une fiche technicien dans Supabase pour pouvoir encoder vos permanences.');
    }
    setCloudLoading(false);
  }
  useEffect(()=>{ if(user) loadCloud(); },[user]);

  async function signIn(e) {
    e.preventDefault(); if(!supabase) return;
    setAuthLoading(true); const {error}=await supabase.auth.signInWithPassword({email,password});
    setAuthLoading(false); if(error) setMessage(error.message); else {setShowLogin(false);setPassword('');}
  }
  async function signOut(){ await supabase?.auth.signOut(); setUser(null); setProfile(null); }

  async function changeAssignment(tech,date,code) {
    if(supabase && user && profile?.app_role!=='admin' && profile?.technician_id!==tech.id){setMessage('Vous ne pouvez modifier que votre propre planning.');return;}
    const keyDate=iso(date); const existing=getAssignment(tech,date);
    if(supabase && user) {
        let error=null;
      if(!code && existing) ({error}=await supabase.from('assignments').delete().eq('id',existing.id));
      else if(code) { const payload={technician_id:tech.id,date:keyDate,code,updated_by:user.id}; const result=existing ? await supabase.from('assignments').update(payload).eq('id',existing.id) : await supabase.from('assignments').insert(payload); error=result.error; }
      if(error){setMessage(`Enregistrement refusé : ${error.message}`);return;}
    }
    setData(prev=>{
      const rest=prev.assignments.filter(a=>!(a.technician_id===tech.id || a.technician_name===tech.name) || a.date!==keyDate);
      if(code) rest.push({id:existing?.id||`local-${Date.now()}`,technician_id:tech.id,technician_name:tech.name,date:keyDate,code});
      return {...prev,assignments:rest};
    });
    setMessage(`${tech.name} · ${keyDate} : ${code || 'affectation supprimée'}`);
  }

  function coverage(date,role) {
    const people=data.technicians.filter(t=>t.role===role);
    const am=data.assignments.filter(a=>a.date===iso(date) && people.some(t=>t.id===a.technician_id || t.name===a.technician_name) && ['AM','ALL'].includes(a.code)).length;
    const pm=data.assignments.filter(a=>a.date===iso(date) && people.some(t=>t.id===a.technician_id || t.name===a.technician_name) && ['PM','ALL'].includes(a.code)).length;
    return {am,pm,rule:coverageRules[role] || {am:null,pm:null}};
  }
  const totalDuty = tech => data.assignments.filter(a=>(a.technician_id===tech.id || a.technician_name===tech.name) && ['AM','PM','ALL'].includes(a.code)).length;
  const visibleTechs = data.technicians.filter(t=>filterRole==='ALL'||t.role===filterRole);
  const weeklyWarnings = days.flatMap(d=>roles.flatMap(role=>{
    const c=coverage(d,role); const missing=[];
    if(c.rule.am!==null && c.am<c.rule.am) missing.push(`${role} · matin ${c.am}/${c.rule.am}`);
    if(c.rule.pm!==null && c.pm<c.rule.pm) missing.push(`${role} · après-midi ${c.pm}/${c.rule.pm}`);
    return missing.length ? [{date:d,role,missing}] : [];
  }));

  function exportCsv(){
    const rows=[['Technicien','Langue','Rôle','Date','Code'],...data.assignments.map(a=>{const t=data.technicians.find(t=>t.id===a.technician_id||t.name===a.technician_name);return [t?.name||a.technician_name,t?.language||'',t?.role||'',a.date,a.code];})];
    const csv='\ufeff'+rows.map(r=>r.map(v=>`"${String(v??'').replaceAll('"','""')}"`).join(';')).join('\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); const a=document.createElement('a');a.href=url;a.download='service-desk-planner-2027.csv';a.click();URL.revokeObjectURL(url);
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><CalendarDays size={21}/></div><div><b>Service Desk</b><span>PLANNER</span></div></div>
      <div className="workspace-label">ESPACE DE TRAVAIL</div>
      <button className={`nav-item ${view==='planning'?'active':''}`} onClick={()=>setView('planning')}><CalendarDays size={18}/> Planning</button>
      <button className={`nav-item ${view==='team'?'active':''}`} onClick={()=>setView('team')}><Users size={18}/> Équipe</button>
      <button className={`nav-item ${view==='stats'?'active':''}`} onClick={()=>setView('stats')}><Activity size={18}/> Statistiques</button>
      <div className="sidebar-bottom">
        <div className="sidebar-note"><ShieldCheck size={17}/><div><b>Règles de couverture</b><span>Contrôles par rôle</span></div></div>
        <div className="version">SERVICE DESK PLANNER <span>v0.1.0 · MVP</span></div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="crumb">Service Desk <span>/</span> {view==='planning'?'Planning':view==='team'?'Équipe':'Statistiques'}</div><div className="top-actions">
        <span className={`connection ${supabase&&user?'online':'demo'}`}><i/>{supabase?(user?'Connecté':'Cloud non connecté'):'Mode démonstration'}</span>
        {supabase ? (user?<button className="icon-btn" title="Se déconnecter" onClick={signOut}><LogOut size={17}/></button>:<button className="btn btn-outline" onClick={()=>setShowLogin(true)}><LogIn size={16}/> Connexion</button>):<span className="demo-label"><Cloud size={15}/> Prêt pour Supabase</span>}
      </div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow">PLANIFICATION ANNUELLE · 2027</div><h1>{view==='planning'?'Planning des permanences':view==='team'?'Gestion de l’équipe':'Vue d’ensemble'}</h1><p>{view==='planning'?'Consultez et gérez les affectations quotidiennes de votre équipe.':view==='team'?'Les profils importés depuis le classeur Calendar_2027.xlsm.':'Répartition des permanences et suivi de la couverture.'}</p></div><div className="heading-actions"><button className="btn btn-outline" onClick={exportCsv}><Download size={16}/> Export CSV</button><button className="btn btn-primary" onClick={()=>setView('planning')}><Plus size={16}/> Mes permanences</button></div></div>
        {message && <div className="toast" role="status"><Check size={16}/>{message}<button onClick={()=>setMessage('')}><X size={15}/></button></div>}
        {view==='planning' && <>
          <div className="metric-grid">
            <Metric label="Techniciens actifs" value={data.technicians.length} sub="Importés du classeur" icon={<Users/>}/>
            <Metric label="Permanences planifiées" value={data.assignments.filter(a=>['AM','PM','ALL'].includes(a.code)).length} sub="AM · PM · ALL" icon={<CalendarDays/>}/>
            <Metric label="Rôles identifiés" value="2" sub="AMG · HELPDESK" icon={<ShieldCheck/>}/>
            <Metric label="Rôle à compléter" value={data.technicians.filter(t=>!t.role).length} sub="Profil à vérifier" icon={<AlertTriangle/>} warning/>
          </div>
          <section className="panel calendar-panel">
            <div className="panel-header"><div><h2>Calendrier hebdomadaire</h2><p>Semaine {weekNo(week)} · du {fmt(week)} au {fmt(addDays(week,4))}</p></div><div className="calendar-controls"><button className="icon-btn" onClick={()=>setWeek(addDays(week,-7))}><ArrowLeft size={17}/></button><button className="btn btn-outline" onClick={()=>setWeek(mondayOf(new Date(2027,0,4)))}>Début 2027</button><button className="icon-btn" onClick={()=>setWeek(addDays(week,7))}><ArrowRight size={17}/></button></div></div>
            <div className="filters"><div className="filter-tabs"><button className={filterRole==='ALL'?'selected':''} onClick={()=>setFilterRole('ALL')}>Toute l’équipe</button><button className={filterRole==='HELPDESK'?'selected':''} onClick={()=>setFilterRole('HELPDESK')}>Helpdesk</button><button className={filterRole==='AMG'?'selected':''} onClick={()=>setFilterRole('AMG')}>AMG</button></div><div className="my-select"><span>Modifier le planning de</span><select value={selected} onChange={e=>setSelected(e.target.value)}>{data.technicians.filter(t=>!supabase||!user||profile?.app_role==='admin'||t.id===profile?.technician_id).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><ChevronDown size={14}/></div></div>
            <div className="calendar-scroll"><table className="schedule-table"><thead><tr><th className="person-col">Technicien</th>{days.map(d=><th key={iso(d)} className={data.holidays.includes(iso(d))?'holiday':''}><b>{fmt(d)}</b><small>{d.toLocaleDateString('fr-BE',{year:'numeric'})}</small></th>)}</tr></thead><tbody>{visibleTechs.map(t=><tr key={t.id} className={t.id===selected?'selected-row':''}><td className="person-cell"><b>{t.name}</b><span>{t.role||'Rôle à définir'} · {t.language||'Langue ?'}</span></td>{days.map(d=>{const a=getAssignment(t,d);return <td key={iso(d)} className={data.holidays.includes(iso(d))?'holiday':''}><button className={`assignment ${a?codeClass(a.code):'code-empty'}`} title={`${t.name} · ${iso(d)}`} onClick={()=>{if(supabase&&user&&profile?.app_role!=='admin'&&t.id!==profile?.technician_id){setMessage('Vous consultez le planning collectif ; seul votre propre planning est modifiable.');return;}setSelected(t.id);}}>{a?.code||'+'}</button></td>})}</tr>)}</tbody></table></div>
            <div className="legend">{codes.map(c=><span key={c.code}><i className={codeClass(c.code)}>{c.code}</i>{c.label}</span>)}</div>
            <div className="panel-footer"><div className="edit-hint"><span className="hint-dot"/> Sélectionnez votre profil, puis modifiez vos propres cellules.</div><span className="muted">Mode {supabase&&user?'connecté':'démo local'}</span></div>
          </section>
          <div className="bottom-grid"><section className="panel"><div className="panel-header compact"><div><h2>Mes permanences</h2><p>{activeTech?.name} · {activeTech?.role||'Rôle à définir'}</p></div><span className="pill">{totalDuty(activeTech)} au total</span></div><div className="editor-grid">{days.map(d=>{const a=getAssignment(activeTech,d);return <div className="editor-day" key={iso(d)}><label>{fmt(d)}</label><select value={a?.code||''} onChange={e=>changeAssignment(activeTech,d,e.target.value)} disabled={supabase&&!user}><option value="">— Aucun —</option>{codes.map(c=><option key={c.code} value={c.code}>{c.code} · {c.label}</option>)}</select></div>})}</div><p className="small-note">{supabase&&!user?'Connectez-vous pour modifier vos affectations.':'En mode démo, les changements sont conservés dans ce navigateur.'}</p></section>
            <section className="panel"><div className="panel-header compact"><div><h2>Couverture par rôle</h2><p>Contrôle des besoins de la semaine</p></div><Activity size={18} className="muted-icon"/></div><div className="coverage-list">{roles.map(role=><div className="coverage-role" key={role}><b>{roleNames[role]}</b><div className="coverage-days">{days.map(d=>{const c=coverage(d,role);const configured=c.rule.am!==null;const ok=configured&&c.am>=c.rule.am&&c.pm>=c.rule.pm;return <div key={iso(d)} className="coverage-day"><span>{d.toLocaleDateString('fr-BE',{weekday:'short'})}</span>{configured?<i className={ok?'status-ok':'status-warn'}>{ok?'OK':'!'}</i>:<i className="status-na">À config.</i>}</div>})}</div></div>)}</div><div className="small-note">HELPDESK : minima historiques 2 AM / 1 PM. AMG : minima à configurer.</div></section></div>
        </>}
        {view==='team' && <section className="panel"><div className="panel-header"><div><h2>Techniciens importés</h2><p>Les données personnelles proviennent du classeur source et sont conservées dans le mode démo local.</p></div><span className="pill">{data.technicians.length} profils</span></div><div className="team-list">{data.technicians.map(t=><div className="team-row" key={t.id}><div className="avatar">{t.name.split(' ').map(x=>x[0]).slice(0,2).join('')}</div><div className="team-person"><b>{t.name}</b><span>{t.language||'Langue à définir'} · {t.source_sheet||'Profil'}</span></div><span className="role-tag">{t.role||'Rôle à définir'}</span><b className="team-count">{totalDuty(t)} <small>permanences</small></b><button className="btn btn-small" onClick={()=>{setSelected(t.id);setView('planning')}}>Planning <ArrowRight size={14}/></button></div>)}</div></section>}
        {view==='stats' && <><div className="metric-grid"><Metric label="AM" value={data.assignments.filter(a=>a.code==='AM').length} sub="Matins" icon={<CalendarDays/>}/><Metric label="PM" value={data.assignments.filter(a=>a.code==='PM').length} sub="Après-midis" icon={<CalendarDays/>}/><Metric label="ALL" value={data.assignments.filter(a=>a.code==='ALL').length} sub="Journées complètes" icon={<Activity/>}/><Metric label="Autres codes" value={data.assignments.filter(a=>!['AM','PM','ALL'].includes(a.code)).length} sub="Présences et absences" icon={<CircleHelp/>}/></div><section className="panel"><div className="panel-header"><div><h2>Répartition par technicien</h2><p>Nombre de journées de permanence (AM + PM + ALL).</p></div></div><div className="stats-list">{data.technicians.map(t=><div className="stats-row" key={t.id}><span>{t.name}</span><div className="bar-track"><i style={{width:`${Math.max(1,totalDuty(t)/Math.max(1,...data.technicians.map(totalDuty))*100)}%`}}/></div><b>{totalDuty(t)}</b></div>)}</div></section></>}
        <footer className="page-footer">Service Desk Planner · Prototype fonctionnel v0.1.0 <span>Les règles de couverture AMG restent à paramétrer.</span></footer>
      </div>
    </main>
    {showLogin&&<div className="modal-backdrop"><form className="login-modal" onSubmit={signIn}><button type="button" className="close-modal" onClick={()=>setShowLogin(false)}><X/></button><div className="brand-icon"><LogIn/></div><h2>Connexion Service Desk</h2><p>Connectez-vous avec votre compte d’équipe.</p><label>Adresse e-mail</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/><label>Mot de passe</label><input type="password" required value={password} onChange={e=>setPassword(e.target.value)}/><button className="btn btn-primary full" disabled={authLoading}>{authLoading?'Connexion…':'Se connecter'}</button><small>Les comptes seront créés et associés aux techniciens dans Supabase.</small></form></div>}
  </div>;
}
function Metric({label,value,sub,icon,warning}){return <div className="metric-card"><div className={`metric-icon ${warning?'warn':''}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong><small>{sub}</small></div></div>}
