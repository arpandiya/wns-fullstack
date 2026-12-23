import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAction, useApi } from '../lib.js';
import { Alert, Field, Input, Loading, NoticeCard } from '../components/ui.jsx';
import { NepalFlag, NzFlag } from '../components/Flags.jsx';

function Carousel({ slides }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hover, setHover] = useState(false);
  const count = slides.length;
  const go = (step) => setIndex((i) => (i + step + count) % count);

  useEffect(() => {
    if (!playing || hover || count < 2) return undefined;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), 5000);
    return () => clearTimeout(timer);
  }, [index, playing, hover, count]);

  const arrow = 'absolute top-1/2 grid h-10 w-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-slate-800/90 text-lg text-white hover:bg-slate-900';
  return (
    <section
      aria-roledescription="carousel" aria-label="Social activities"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
    >
      <div className="relative aspect-3/2 sm:aspect-16/9">
        {slides.map((s, i) => (
          <img key={s.id} src={s.imageUrl} alt="" aria-hidden={i !== index}
            className={`absolute inset-0 mx-auto size-full object-contain object-bottom px-4 transition-opacity duration-700 sm:px-11 ${i === index ? 'opacity-100' : 'opacity-0'}`} />
        ))}
        {count > 1 && (
          <>
            <button className={`${arrow} left-3`} aria-label="Previous photo" onClick={() => go(-1)}>←</button>
            <button className={`${arrow} right-3`} aria-label="Next photo" onClick={() => go(1)}>→</button>
          </>
        )}
      </div>
      <p className="rounded-b-lg bg-linear-to-r from-purple-600 to-pink-700 px-4 py-4 text-center text-sm shadow-lg sm:text-base">
        {slides[index % count].caption}
      </p>
      {count > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          {slides.map((s, i) => (
            <button key={s.id} aria-label={`Show slide ${i + 1}`} aria-current={i === index}
              onClick={() => setIndex(i)}
              className={`size-3 cursor-pointer rounded-full ${i === index ? 'bg-blue-600' : 'bg-slate-400'}`} />
          ))}
          <button className="ml-2 cursor-pointer text-xs text-white/70 hover:text-white" onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
        </div>
      )}
    </section>
  );
}

function ContactForm() {
  const { busy, error, run } = useAction();
  const [success, setSuccess] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const element = e.currentTarget;
    const body = Object.fromEntries(new FormData(element));
    setSuccess('');
    run(async () => {
      const res = await api('/public/enquiries', { method: 'POST', body });
      element.reset();
      setSuccess(res.message);
    });
  };
  return (
    <form onSubmit={submit} className="card mx-auto max-w-xl space-y-4">
      <Alert tone="success">{success}</Alert>
      <Alert>{error}</Alert>
      <Field label="I would like to">
        <select className="input" name="type">
          <option value="membership">Request a new membership</option>
          <option value="enquiry">Ask about the society</option>
        </select>
      </Field>
      <Input label="Your name" name="name" required maxLength={100} autoComplete="name" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Email" name="email" type="email" required autoComplete="email" />
        <Input label="Phone (optional)" name="phone" type="tel" maxLength={30} autoComplete="tel" />
      </div>
      <Field label="Message">
        <textarea className="input" name="message" rows={5} required maxLength={3000} />
      </Field>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <p className="text-xs text-slate-500">We use these details only to reply to you about the society.</p>
      <button className="btn w-full" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
    </form>
  );
}

const Section = ({ id, title, children }) => (
  <section id={id} className="scroll-mt-4 space-y-6">
    <h2 className="mx-auto w-fit border-b-2 border-white px-1.5 pb-1 text-lg font-bold">{title}</h2>
    {children}
  </section>
);

function ExecutiveCard({ member }) {
  return (
    <div className="w-40 rounded-sm border-4 border-slate-200 p-1 text-center sm:w-44">
      <div className="aspect-5/7 border border-white/70 bg-white/10">
        {member.photoUrl ? (
          <img src={member.photoUrl} alt="" className="size-full object-cover" />
        ) : (
          <div aria-hidden className="grid size-full place-items-center text-3xl font-bold">
            {member.fullName.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}
          </div>
        )}
      </div>
      <p className="border-b border-white bg-linear-to-b from-purple-400 to-purple-600 px-1 py-2 text-sm font-bold">{member.fullName}</p>
      <p className="bg-linear-to-b from-indigo-500/80 to-blue-900 px-0.5 py-1.5 text-sm text-slate-200">{member.designation}</p>
    </div>
  );
}

export default function Landing({ loggedIn }) {
  const { data, error } = useApi('/public/landing');
  useEffect(() => {
    if (data) document.title = data.societyName;
  }, [data]);
  // Hash routing owns the URL, so scroll instead of using #anchors
  const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  const [lead, ...others] = data?.executives ?? [];
  const link = 'cursor-pointer rounded-full px-3 py-1 text-sm text-white/90 hover:bg-white/15';

  return (
    <div className="min-h-screen bg-linear-to-r/srgb from-[#2447de] to-[#b11f1f] font-['Ubuntu',sans-serif] text-white">
      <header className="mx-auto max-w-4xl px-4 pt-5">
        <div className="flex items-center justify-between gap-2">
          <NepalFlag />
          <div className="flex min-w-0 flex-col items-center text-center">
            <img src="/logo.png" alt="Society logo" className="size-14 rounded-full bg-white" />
            <h1 className="mt-1 border-b border-white text-base font-medium sm:text-xl">{data?.societyName}</h1>
            <p lang="ne" className="font-['Noto_Sans_Devanagari',sans-serif] text-sm font-medium sm:text-base">{data?.societyNameLocal}</p>
          </div>
          <NzFlag />
        </div>
        <nav className="mt-3 flex flex-wrap items-center justify-center gap-1">
          <button className={link} onClick={() => jump('executive')}>Committee</button>
          <button className={link} onClick={() => jump('notices')}>Notices</button>
          <button className={link} onClick={() => jump('contact')}>Contact</button>
          <a href={loggedIn ? '#/' : '#/login'} className="rounded-full border border-white/70 px-3 py-1 text-sm hover:bg-white/15">
            {loggedIn ? 'Dashboard' : 'Member login'}
          </a>
        </nav>
      </header>

      <main className="mx-auto max-w-4xl space-y-12 py-4 pb-12">
        {!data && <div className="px-4 text-slate-800"><Loading error={error} /></div>}
        {data && (
          <>
            {data.slides.length > 0 && <Carousel slides={data.slides} />}

            <Section id="executive" title="Executive Members">
              {lead ? (
                <div className="space-y-8 px-2">
                  <div className="flex justify-center"><ExecutiveCard member={lead} /></div>
                  <ul className="mx-auto flex max-w-xl flex-wrap justify-center gap-x-4 gap-y-8">
                    {others.map((m) => <li key={m.id}><ExecutiveCard member={m} /></li>)}
                  </ul>
                </div>
              ) : <p className="text-center text-sm">Committee details coming soon.</p>}
            </Section>

            <Section id="notices" title="Notices">
              <div className="flex flex-wrap items-start justify-center gap-4 px-4">
                {data.notices.map((n) => (
                  <div key={n.id} className="w-full text-slate-800 sm:w-72"><NoticeCard notice={n} /></div>
                ))}
              </div>
              {!data.notices.length && <p className="text-center text-sm">No public notices right now.</p>}
            </Section>
          </>
        )}
        <Section id="contact" title="Join Us or Get in Touch">
          <div className="px-4 text-slate-800"><ContactForm /></div>
        </Section>
      </main>
    </div>
  );
}
