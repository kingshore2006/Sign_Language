import { useEffect, useState } from 'react'
import { LogOut, Save, Volume2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import api from '../services/api'
import { useAuth } from '../context/AuthContext.jsx'
import { speak } from '../services/speechService'

export default function Profile(){
  const {user,setUser,logoutSession,autoSpeak,setAutoSpeak}=useAuth()
  const [profile,setProfile]=useState({full_name:'',phone:''})
  const [password,setPassword]=useState({current_password:'',new_password:''})
  const [message,setMessage]=useState('')
  const navigate=useNavigate()

  useEffect(()=>{api.get('/api/profile').then(r=>setProfile({full_name:r.data.full_name,phone:r.data.phone||''}))},[])
  const save=async()=>{const r=await api.put('/api/profile',profile);setUser(r.data);localStorage.setItem('sign_user',JSON.stringify(r.data));setMessage('Profile updated successfully.')}
  const change=async()=>{await api.put('/api/profile/password',password);setPassword({current_password:'',new_password:''});setMessage('Password changed successfully.')}

  return <DashboardLayout><div className="mx-auto max-w-4xl"><header><p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Account</p><h1 className="mt-2 text-3xl text-white">Profile settings</h1></header><div className="mt-8 grid gap-5 md:grid-cols-2">
    <section className="glass p-6"><h2 className="text-xl text-white">Personal details</h2><div className="mt-6 space-y-4"><label className="block text-sm text-slate-300">Display name<input value={profile.full_name} onChange={e=>setProfile({...profile,full_name:e.target.value})} className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none"/></label><label className="block text-sm text-slate-300">Phone<input value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})} className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none"/></label><label className="block text-sm text-slate-300">Email<input value={user?.email||''} disabled className="mt-2 h-12 w-full rounded-xl border border-white/8 bg-white/[0.03] px-4 text-slate-500"/></label><button onClick={save} className="btn-primary"><Save size={17}/>Save changes</button></div></section>
    <section className="glass p-6"><h2 className="text-xl text-white">Voice & security</h2><div className="mt-6 space-y-4"><div className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[0.03] p-4"><div><p className="text-sm text-white">Auto-speak predictions</p><p className="mt-1 text-xs text-slate-400">Automatically say the detected letter.</p></div><button type="button" role="switch" aria-checked={autoSpeak} onClick={()=>setAutoSpeak(!autoSpeak)} className={`relative h-6 w-11 rounded-full ${autoSpeak?'bg-mint-400':'bg-white/15'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${autoSpeak?'left-6':'left-1'}`}/></button></div><button type="button" onClick={()=>speak('A')} className="btn-speak w-full justify-center"><Volume2 size={17}/>Test voice</button><label className="block text-sm text-slate-300">Current password<input type="password" value={password.current_password} onChange={e=>setPassword({...password,current_password:e.target.value})} className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none"/></label><label className="block text-sm text-slate-300">New password<input type="password" value={password.new_password} onChange={e=>setPassword({...password,new_password:e.target.value})} className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none"/></label><button onClick={change} className="btn-ghost">Change password</button><button onClick={()=>{logoutSession();navigate('/login')}} className="btn-ghost w-full justify-center border-red-400/20 text-red-300"><LogOut size={17}/>Log out</button></div></section>
  </div>{message&&<p className="mt-5 rounded-xl border border-electric-400/20 bg-electric-400/10 px-4 py-3 text-sm text-electric-400">{message}</p>}</div></DashboardLayout>
}
