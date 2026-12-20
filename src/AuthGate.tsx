import {useEffect,useState} from 'react';
import type {FormEvent,ReactNode} from 'react';
import {onAuthStateChanged,sendPasswordResetEmail,signInWithEmailAndPassword,createUserWithEmailAndPassword,updateProfile,signOut,type User} from 'firebase/auth';
import {auth,firebaseConfigured} from './lib/firebase';
import ClientPortal from './ClientPortal';
export default function AuthGate({children}:{children:(user:User)=>ReactNode}){
 const portalToken=new URLSearchParams(window.location.search).get('portal');
 if(portalToken)return <ClientPortal token={portalToken}/>;
 const [user,setUser]=useState<User|null>(null),[checking,setChecking]=useState(true);
 const [mode,setMode]=useState<'signin'|'signup'|'reset'>('signin');
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!auth){setChecking(false);return}return onAuthStateChanged(auth,u=>{setUser(u);setChecking(false)})},[]);
 const submit=async(e:FormEvent)=>{e.preventDefault();setError('');setBusy(true);try{
  if(!auth)throw new Error('Firebase is not configured.');
  if(mode==='reset'){await sendPasswordResetEmail(auth,email);setError('Password reset email sent. Check your inbox.')}
  else if(mode==='signup'){const credential=await createUserWithEmailAndPassword(auth,email,password);if(name.trim())await updateProfile(credential.user,{displayName:name.trim()})}
  else await signInWithEmailAndPassword(auth,email,password);
 }catch(err){setError(err instanceof Error?err.message:'Authentication failed. Please try again.')}finally{setBusy(false)}};
 if(!firebaseConfigured)return <div className="auth-shell"><div className="auth-card"><div className="auth-brand">paytrack<span>.</span></div><h1>Connect your Firebase project</h1><p>Phase 2 is ready for Firebase Authentication and Firestore. Add the six VITE_FIREBASE values from your Firebase Web App to Vercel environment variables and your local .env file.</p><ol><li>Create a Firebase project.</li><li>Enable Email/Password in Authentication.</li><li>Create a Cloud Firestore database.</li><li>Copy the Firebase Web App configuration into the environment variables.</li><li>Publish the repository's firestore.rules.</li></ol><p className="auth-hint">No Firebase keys are hard-coded into this repository. Never add service-account credentials to frontend code.</p></div></div>;
 if(checking)return <div className="auth-shell"><div className="auth-card">Loading your secure workspace…</div></div>;
 if(user)return <>{children(user)}<button className="signout-float" onClick={()=>void signOut(auth!)}>Sign out</button></>;
 return <div className="auth-shell"><form className="auth-card" onSubmit={submit}><div className="auth-brand">paytrack<span>.</span></div><p className="auth-kicker">YOUR BUSINESS, IN ONE PLACE</p><h1>{mode==='signup'?'Create your account':mode==='reset'?'Reset your password':'Welcome back'}</h1><p className="auth-sub">{mode==='signup'?'Start managing your clients, invoices and payments securely.':mode==='reset'?'We will email you a password reset link.':'Sign in to access your private PayTrack workspace.'}</p>
 {mode==='signup'&&<label>Full name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}
 <label>Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/></label>
 {mode!=='reset'&&<label>Password<input required minLength={6} type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/></label>}
 {error&&<p className={error.startsWith('Password reset')?'auth-success':'auth-error'}>{error}</p>}
 <button className="primary auth-submit" disabled={busy}>{busy?'Please wait…':mode==='signup'?'Create account':mode==='reset'?'Send reset link':'Sign in'}</button>
 <div className="auth-links">{mode==='signin'?<><button type="button" onClick={()=>{setMode('signup');setError('')}}>Create account</button><button type="button" onClick={()=>{setMode('reset');setError('')}}>Forgot password?</button></>:<button type="button" onClick={()=>{setMode('signin');setError('')}}>Back to sign in</button>}</div>
 <p className="auth-foot">Your records are stored in your own authenticated Firestore account.</p></form></div>;
}
