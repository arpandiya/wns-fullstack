import { useEffect, useState } from 'react';
import { api, setOnExpired } from './api.js';
import { useHashRoute } from './lib.js';
import Layout from './components/Layout.jsx';
import AuthPage from './pages/AuthPage.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Notices from './pages/Notices.jsx';
import Members from './pages/Members.jsx';
import Renewals from './pages/Renewals.jsx';
import Plans from './pages/Plans.jsx';
import Profile from './pages/Profile.jsx';
import Landing from './pages/Landing.jsx';
import Website from './pages/Website.jsx';
import Enquiries from './pages/Enquiries.jsx';

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = checking, null = logged out
  const [message, setMessage] = useState('');
  const route = useHashRoute();

  useEffect(() => {
    setOnExpired(() => setUser(null));
    api('/members/me').then(setUser, () => setUser(null));
  }, []);

  const signedOut = (text = '') => {
    setMessage(text);
    setUser(null);
    window.location.hash = text ? '/login' : '/';
  };
  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
      signedOut();
    } catch (err) {
      window.alert(`Could not log out: ${err.message}`);
    }
  };

  // The public page needs no login: "/" for visitors, "/home" for members
  if (route === '/home' || (!user && route === '/')) return <Landing loggedIn={!!user} />;
  if (user === undefined) return <p className="p-8 text-center text-slate-500">Loading…</p>;
  if (!user) {
    const onLogin = (u) => { setMessage(''); setUser(u); window.location.hash = '/'; };
    return <AuthPage message={message} onLogin={onLogin} />;
  }

  const isAdmin = user.role === 'admin';
  // These checks only tidy the UI. The API enforces every permission.
  const pages = [
    ['/', 'Dashboard', <Dashboard isAdmin={isAdmin} />],
    ['/notices', 'Notices', <Notices canEdit={user.role !== 'member'} />],
    ['/members', 'Members', <Members user={user} onSelfChange={setUser} />],
    ['/renewals', 'Renewals', <Renewals isAdmin={isAdmin} />],
    ...(user.role !== 'member' ? [['/website', 'Website', <Website />]] : []),
    ...(isAdmin ? [['/enquiries', 'Enquiries', <Enquiries />], ['/plans', 'Plans', <Plans />]] : []),
    ['/profile', 'My profile', <Profile user={user} onSaved={setUser} onPasswordChanged={signedOut} />],
  ];
  const [, , page] = pages.find(([path]) => path === route) || pages[0];

  return (
    <Layout user={user} route={route} links={pages.map(([path, label]) => [path, label])} onLogout={logout}>
      {page}
    </Layout>
  );
}
