import { Avatar } from './ui.jsx';

export default function Layout({ user, links, route, onLogout, children }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <a href="#/" className="text-lg font-bold text-indigo-700">Society Portal</a>
          <div className="flex items-center gap-3">
            <a href="#/profile" className="flex items-center gap-2 text-sm font-medium">
              <Avatar member={user} size="size-8" />
              <span className="hidden sm:inline">{user.fullName}</span>
            </a>
            <button className="btn btn-light btn-sm" onClick={onLogout}>Log out</button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
          {links.map(([path, label]) => (
            <a
              key={path}
              href={`#${path}`}
              aria-current={route === path ? 'page' : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${route === path ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {label}
            </a>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">{children}</main>
    </div>
  );
}
