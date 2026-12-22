import { ArrowLeft, ArrowRight, Award, Check, ChevronRight, LockKeyhole, UserRound, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { accounts, emptyProgress, errorMessage } from './account'
import type { Account, Completion, Progress } from './account'
import { detailFor, levels, orderedIds } from './catalog'
import { loadExercise, loadPoseCatalog } from './pose'
import type { Exercise, PoseOption } from './pose'
import { ProfilePhoto } from './ProfilePhoto'
import { PoseImage } from './PoseImage'
import { Training } from './Training'
import { usePoseCompleteVoice } from './voice'

function Header({ account, openLogin }: { account: Account | null; openLogin: () => void }) {
  return <header className="site-header">
    <Link to="/" className="brand" aria-label="Pozy Yoga beranda">pozy yoga</Link>
    <nav aria-label="Navigasi utama">
      <NavLink to="/" end>Home</NavLink>
      <NavLink to="/tentang">About Us</NavLink>
      {account
        ? <NavLink to="/profil" aria-label="Profil" title="Profil" className="profile-nav"><UserRound size={20} aria-hidden="true" /></NavLink>
        : <button onClick={openLogin}>Login</button>}
    </nav>
  </header>
}

function Login({ onClose, authenticated }: { onClose: () => void; authenticated: (account: Account) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [register, setRegister] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const preview = accounts.mode === 'preview'

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') || '').trim()
    if ((preview || register) && !name) { setError('Masukkan nama terlebih dahulu.'); return }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const account = await accounts.authenticate(String(data.get('email') || '').trim(), String(data.get('password') || ''), name, register)
      if (account) authenticated(account)
      else setNotice('Akun dibuat. Buka email konfirmasi untuk mengaktifkan akun.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={ref} className="login-dialog" aria-labelledby="login-title" onCancel={onClose}>
    <button className="dialog-close" type="button" onClick={onClose} aria-label="Tutup login"><X /></button>
    <h2 id="login-title">{register ? 'Buat akun' : 'Login'}</h2>
    {preview && <p className="preview-note">Pratinjau lokal. Progres disimpan di browser ini.</p>}
    <form onSubmit={submit}>
      {(preview || register) && <label>Nama<input name="name" placeholder="Nama Anda" autoComplete="name" maxLength={60} required /></label>}
      {!preview && <>
        <label>Email<input type="email" name="email" placeholder="nama@email.com" autoComplete="email" required /></label>
        <label>Kata sandi<input name="password" type="password" placeholder="Kata sandi" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 6 : undefined} required /></label>
      </>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <button className="button auth-submit" disabled={busy}>{busy ? 'Memproses…' : preview ? 'Masuk pratinjau' : register ? 'Daftar' : 'Login'}</button>
      {!preview && <button className="button auth-switch" type="button" disabled={busy} onClick={() => {
        setRegister(value => !value); setError(''); setNotice('')
      }}>{register ? 'Kembali ke login' : 'Sign up'}</button>}
    </form>
  </dialog>
}

function Home({ header }: { header: ReactNode }) {
  return <div className="home-shell">
    <section className="hero">
      {header}
      <div className="hero-copy">
        <p className="hero-label">Latihan yoga bertahap</p>
        <h1>Your daily<br />yoga space</h1>
        <p>Ikuti setiap tahap dengan panduan kamera, koreksi posisi, dan timer otomatis. Selesaikan satu pose untuk membuka pose berikutnya.</p>
        <Link className="button primary" to="/#latihan">Mulai Latihan <ArrowRight size={18} /></Link>
      </div>
    </section>
  </div>
}

function About() {
  return <main className="page about-page">
    <Link className="back-link" to="/"><ArrowLeft size={16} /> Kembali ke beranda</Link>
    <div className="about-content">
      <p className="section-label">About Us</p>
      <h1>Tentang Pozy Yoga</h1>
      <p className="lead">Ruang untuk berlatih yoga secara mandiri, satu tahap demi satu tahap.</p>
      <div className="about-points">
        <section><h2>Panduan setiap tahap</h2><p>Ikuti petunjuk, lihat koreksi posisi, dan tahan pose hingga timer selesai.</p></section>
        <section><h2>Progres pribadi</h2><p>Pose terbuka berurutan. Progres akun tersimpan, sementara kamera diproses di perangkat Anda.</p></section>
      </div>
      <Link className="button primary" to="/#latihan">Lihat rangkaian pose <ArrowRight size={17} /></Link>
    </div>
  </main>
}

function Catalog({ options, progress, account, openLogin }: {
  options: PoseOption[]; progress: Progress; account: Account | null; openLogin: (target: string) => void
}) {
  const byId = new Map(options.map(pose => [pose.id, pose]))
  return <section className="page catalog-page" aria-labelledby="catalog-title">
    <div className="catalog-header">
      <div><p className="section-label">Ruang latihan</p><h2 id="catalog-title">Rangkaian latihan</h2><p>{account ? `Selamat datang, ${account.name}. Pilih pose yang terbuka untuk melanjutkan.` : 'Jelajahi pose dari level pemula hingga lanjutan. Masuk untuk memulai dan menyimpan progres.'}</p></div>
      {account && <div className="catalog-progress"><strong>{progress.completed.length} / {orderedIds.length}</strong><span>Pose selesai</span></div>}
    </div>
    {levels.map(({ title, start, count }, level) => <section className="level" key={title}>
      <h2>Level {level + 1}: {title}</h2>
      <div className="pose-grid">{orderedIds.slice(start, count).map(id => {
        const pose = byId.get(id)
        const detail = detailFor(id)
        const complete = progress.completed.includes(id)
        const unlocked = orderedIds.slice(0, orderedIds.indexOf(id)).every(previous => progress.completed.includes(previous))
        const status = !pose ? 'Data belum tersedia' : complete ? 'Selesai' : unlocked ? 'Terbuka' : 'Terkunci'
        return <article className="pose-card" key={id}>
          <div className="pose-media">
            {id === 'kati-chakrasana' ? (
              <img
                src="/illustrations/kati-chakrasana-home.png"
                alt="Kati Chakrasana"
                loading="lazy"
              />
            ) : (
              <PoseImage illustrationId={`${id}-step-${detail.cover}`} label={pose?.name || id} />
            )}
            <span className="pose-status">{status === 'Terkunci' && <LockKeyhole size={13} />}{complete && <Check size={13} />}{status}</span>
          </div>
          <div className="pose-copy">
            <div className="pose-name">
              <h3>{pose?.name || id.replaceAll('-', ' ')}</h3>
              {pose && <span className="pose-stage-count">{pose.stageCount} tahap</span>}
            </div>
            <div className="tags">{detail.tags.map(tag => <span key={tag}>{tag}</span>)}</div>
            <p>{detail.description}</p>
            {pose && unlocked && (account
              ? <Link className="pose-link" to={`/latihan/${id}`}>{complete ? 'Latihan lagi' : 'Mulai pose'} <ArrowRight size={16} /></Link>
              : <button className="pose-link" onClick={() => openLogin(`/latihan/${id}`)}>Masuk untuk mulai <ArrowRight size={16} /></button>)}
          </div>
        </article>
      })}</div>
    </section>)}
  </section>
}

function Practice({ catalog, progress, account, update }: {
  catalog: PoseOption[]; progress: Progress; account: Account; update: (value: Progress) => void
}) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [loadingError, setLoadingError] = useState('')
  const [phase, setPhase] = useState<'ready' | 'training' | 'saving' | 'result'>('ready')
  const [completion, setCompletion] = useState<Completion | null>(null)
  usePoseCompleteVoice(phase === 'result' && completion !== null)
  const [saveError, setSaveError] = useState('')
  const pending = useRef(false)
  const current = useRef(true)
  const position = orderedIds.indexOf(id)
  const available = position >= 0 && catalog.some(pose => pose.id === id)
  const unlocked = available && orderedIds.slice(0, position).every(previous => progress.completed.includes(previous))

  useEffect(() => {
    current.current = true
    return () => { current.current = false }
  }, [])

  useEffect(() => {
    if (!unlocked) return
    const controller = new AbortController()
    loadExercise(id, controller.signal).then(setExercise).catch(error => {
      if (!controller.signal.aborted) setLoadingError(errorMessage(error))
    })
    return () => controller.abort()
  }, [id, unlocked])

  async function finish() {
    if (pending.current) return
    pending.current = true
    setPhase('saving')
    setSaveError('')
    try {
      const result = await accounts.complete(account, id)
      if (!current.current) return
      update(result)
      setCompletion(result)
      setPhase('result')
    } catch (cause) {
      if (current.current) setSaveError(errorMessage(cause))
    } finally {
      pending.current = false
    }
  }

  if (!unlocked) return <main className="page message-page"><LockKeyhole /><h1>{available ? 'Pose terkunci' : 'Pose belum tersedia'}</h1>
    <p>{available ? 'Selesaikan pose sebelumnya untuk membuka tahap ini.' : 'Pilih pose yang tersedia di katalog latihan.'}</p><Link className="button primary" to="/#latihan">Kembali ke latihan</Link></main>
  if (!exercise) return <main className="page message-page"><p role={loadingError ? 'alert' : 'status'}>{loadingError || 'Memuat pose…'}</p><Link to="/#latihan">Kembali ke latihan</Link></main>

  if (phase === 'training') return <Training exercise={exercise} onBack={() => navigate('/#latihan')} onComplete={() => { void finish() }} />
  if (phase === 'saving') return <main className="page message-page">
    <h1>Menyimpan hasil</h1>
    {saveError ? <><p role="alert">{saveError}</p><button className="button primary" onClick={() => { void finish() }}>Coba simpan lagi</button></>
      : <p role="status">Mencatat kelulusan pose Anda…</p>}
  </main>

  if (phase === 'result' && completion) {
    const nextId = orderedIds[position + 1]
    const next = catalog.find(pose => pose.id === nextId)
    return <main className="page result-page">
      <div className="result-intro"><span className="result-icon"><Check size={32} /></span><p className="section-label">Ringkasan latihan</p>
        <h1>{exercise.name}</h1><p>{exercise.steps.length} dari {exercise.steps.length} tahap lulus.</p>
        {completion.newlyEarned.map(count => <p className="award-notice" key={count}><Award size={18} />{levels.find(item => item.count === count)?.badge}</p>)}
        {!nextId && <p>Seluruh rangkaian pose sudah selesai.</p>}
      </div>
      <ol className="step-list">{exercise.steps.map(step => <li key={step.id}><span>{step.label}</span><strong><Check size={16} /> Lulus</strong></li>)}</ol>
      <div className="actions"><Link className="button secondary" to="/">Kembali ke Beranda</Link>{next && <Link className="button primary" to={`/latihan/${next.id}`}>Lanjut ke {next.name}<ArrowRight size={16} /></Link>}</div>
    </main>
  }

  const detail = detailFor(id)
  return <main className="page detail-page">
    <Link className="back-link" to="/#latihan"><ArrowLeft size={16} /> Semua pose</Link>
    <div className="detail-grid">
      <div className="detail-media"><PoseImage illustrationId={`${id}-step-${detail.cover}`} label={exercise.name} /></div>
      <div><p className="section-label">{exercise.steps.length} tahap</p><h1>{exercise.name}</h1><p className="lead">{detail.description}</p>
        <ol className="step-list">{exercise.steps.map(step => <li key={step.id}><span>{step.label}</span><span>{step.holdMs / 1000} dtk</span></li>)}</ol>
        <button className="button primary" onClick={() => setPhase('training')}>Mulai latihan <ArrowRight size={17} /></button>
      </div>
    </div>
  </main>
}

function Profile({ account, progress, signOut }: { account: Account; progress: Progress; signOut: () => void }) {
  const badges = levels.filter(level => progress.earned.includes(level.count))

  return <main className="page profile-page">
    <div className="profile-heading">
      <ProfilePhoto key={account.id} account={account} />
      <div><p className="section-label">Profil</p><h1>{account.name}</h1><p>{progress.completed.length} dari {orderedIds.length} pose selesai</p></div>
    </div>
    <section className="profile-achievements" aria-labelledby="profile-achievements-title">
      <h2 id="profile-achievements-title">Achievement</h2>
      {badges.length ? <ul className="profile-badges">
        {badges.map(level => <li key={level.count}><Award size={17} />{level.badge}<small>{level.title}</small></li>)}
      </ul> : <p>Selesaikan semua pose dalam satu level untuk mendapatkan tag pertamamu.</p>}
    </section>
    <div className="actions">
      <Link className="button primary" to="/#latihan">Lihat rangkaian pose <ArrowRight size={16} /></Link>
      <button className="button secondary" onClick={signOut}>Keluar</button>
    </div>
  </main>
}

function PracticeDialog({ children, close }: { children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!node?.open) node?.showModal()
  }, [])
  return <dialog ref={dialog} className="practice-dialog" aria-label="Sesi latihan" onCancel={event => {
    event.preventDefault()
    close()
  }}>{children}</dialog>
}

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const [account, setAccount] = useState<Account | null>(null)
  const [initial, setInitial] = useState(true)
  const [progress, setProgress] = useState<Progress>(emptyProgress)
  const [catalog, setCatalog] = useState<PoseOption[]>([])
  const [readyFor, setReadyFor] = useState('')
  const [catalogReady, setCatalogReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [authError, setAuthError] = useState('')
  const [retry, setRetry] = useState(0)
  const [loginTarget, setLoginTarget] = useState('')
  const home = location.pathname === '/'
  const inPractice = location.pathname.startsWith('/latihan/') && location.pathname !== '/latihan/'

  useEffect(() => {
    let active = true
    let updated = false
    const unsubscribe = accounts.subscribe(value => {
      updated = true
      if (active) { setAccount(value); setInitial(false) }
    })
    accounts.current().then(value => {
      if (active && !updated) setAccount(value)
    }).catch(error => {
      if (active) setAuthError(errorMessage(error))
    }).finally(() => { if (active) setInitial(false) })
    return () => { active = false; unsubscribe() }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadPoseCatalog(controller.signal).then(options => {
      if (!controller.signal.aborted) { setCatalog(options); setCatalogReady(true) }
    }).catch(error => { if (!controller.signal.aborted) setLoadError(errorMessage(error)) })
    return () => controller.abort()
  }, [retry])

  const accountId = account?.id
  useEffect(() => {
    let active = true
    if (accountId) {
      accounts.progress({ id: accountId, name: '' }).then(value => {
        if (active) { setProgress(value); setReadyFor(accountId) }
      }).catch(error => { if (active) setLoadError(errorMessage(error)) })
    }
    return () => { active = false }
  }, [accountId, retry])

  useEffect(() => {
    if (location.pathname === '/' && location.hash === '#latihan') {
      document.getElementById('latihan')?.scrollIntoView()
    } else if (!inPractice) {
      window.scrollTo(0, 0)
    }
  }, [location.pathname, location.hash, inPractice])

  function start(target = '/#latihan') {
    if (account) navigate(target)
    else setLoginTarget(target)
  }

  async function signOut() {
    try {
      await accounts.signOut()
      setAccount(null)
      setProgress(emptyProgress)
      setReadyFor('')
      navigate('/')
    } catch (error) { setAuthError(errorMessage(error)) }
  }

  const header = <Header account={account} openLogin={() => setLoginTarget('/profil')} />
  const loading = initial || !catalogReady || (account !== null && readyFor !== account.id)
  const retryNotice = <div className="page message-page">
    <p role={loadError ? 'alert' : 'status'}>{loadError || 'Memuat latihan…'}</p>
    {loadError && <button className="button secondary" onClick={() => { setLoadError(''); setRetry(value => value + 1) }}>Coba lagi</button>}
  </div>

  return <>
    {(home || inPractice) && <main>
      <Home header={header} />
      <div id="latihan">
        {loading || loadError ? retryNotice
          : <Catalog options={catalog} progress={account ? progress : emptyProgress} account={account} openLogin={setLoginTarget} />}
      </div>
    </main>}
    {authError && <p className="global-alert" role="alert">{authError}</p>}
    <Routes>
      <Route path="/" element={null} />
      <Route path="/tentang" element={<><div className="header-wrap">{header}</div><About /></>} />
      <Route path="/profil" element={<>
        <div className="header-wrap">{header}</div>
        {initial || (account && readyFor !== account.id) ? retryNotice
          : account ? <Profile account={account} progress={progress} signOut={() => { void signOut() }} />
          : <main className="page message-page"><h1>Profil</h1><p>Masuk untuk melihat progres dan achievement Anda.</p>
            <button className="button primary" onClick={() => start('/profil')}>Login</button></main>}
      </>} />
      <Route path="/latihan" element={<Navigate to="/#latihan" replace />} />
      <Route path="/latihan/:id" element={<PracticeDialog close={() => navigate('/#latihan')}>
        {loading || loadError ? retryNotice : account
          ? <Practice key={location.pathname + account.id} catalog={catalog} progress={progress} account={account} update={setProgress} />
          : <main className="page message-page">
            <Link className="back-link" to="/#latihan"><ArrowLeft size={16} /> Semua pose</Link>
            <h1>Masuk untuk latihan</h1><p>Progres akan tersimpan untuk akun Anda.</p>
            <button className="button primary" onClick={() => start(location.pathname)}>Login <ChevronRight size={16} /></button>
          </main>}
      </PracticeDialog>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    {loginTarget && <Login onClose={() => setLoginTarget('')} authenticated={value => {
      const target = loginTarget
      setAuthError('')
      setLoadError('')
      setAccount(value)
      setLoginTarget('')
      navigate(target)
    }} />}
  </>
}