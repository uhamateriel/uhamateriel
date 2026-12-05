import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, ChangeEvent } from 'react'
import {
  Activity, ArrowDownUp, Boxes, Bug, Check, CheckCircle2, ChevronDown, CircleHelp,
  CircleAlert, ClipboardList, Clock3, DoorOpen, Download, FilePlus2, Filter,
  ImagePlus, LogIn, PackageCheck, Pencil, Plus, Search,
  Settings2, Shield, ShieldAlert, Trash2, Users, X,
} from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured } from './lib/supabase'
import uhaLogo from './assets/uhamateriel-logo.svg'
import './App.css'
type Role = 'invited' | 'pending' | 'student' | 'professor' | 'admin' | 'blocked'
type TabId = 'add' | 'borrowed' | 'logs' | 'accounts' | 'protection'
type Equipment = {
  id: string
  name: string
  room: string
  photo: string
  photoPath?: string
  checkedOut: boolean
  borrower: string
  borrowerId: string
  borrowedAt: string
  returner: string
  returnerId: string
  returnedAt: string
  reportReason: string
  reportedBy: string
  reportedAt: string
  verifiedBy: string
  verifiedAt: string
  note?: string
  addedBy?: string
  addedById?: string
}
type Account = { id: string; name: string; email: string; role: Role; lastLoginAt: string | null; joinedAt: string; protectedAdmin?: boolean }
type BugReport = { id: string; reporter_name: string; message: string; created_at: string; resolved_at: string | null }
type ProtectionSettings = { level: number; signupEnabled: boolean; allowlistEnabled: boolean; allowlist: string }
type Modal = { type: 'report' | 'delete' | 'edit' | 'delete-account'; itemId: string } | { type: 'identity'; action: 'add' | 'borrow' | 'return'; itemId?: string } | null

const tabs: { id: TabId; label: string; icon: typeof PackageCheck }[] = [
  { id: 'add', label: 'Ajouter du matériel', icon: FilePlus2 },
  { id: 'borrowed', label: 'Matériel emprunté', icon: PackageCheck },
  { id: 'logs', label: 'Journal', icon: ClipboardList },
  { id: 'accounts', label: 'Comptes', icon: Users },
  { id: 'protection', label: 'Protection', icon: Shield },
]

const ago = (days: number, hours = 10) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(hours, 15, 0, 0)
  return date.toISOString()
}

const seedItems: Equipment[] = [
  { id: 'geii-001', name: 'Multimètre Fluke 117', room: 'Atelier GEII · A012', photo: '', checkedOut: true, borrower: 'Noah Bernard', borrowerId: 'student-1', borrowedAt: ago(0, 9), returner: '', returnerId: '', returnedAt: '', reportReason: '', reportedBy: '', reportedAt: '', verifiedBy: '', verifiedAt: '' },
  { id: 'geii-002', name: 'Oscilloscope Rigol DS1054Z', room: 'Laboratoire GEII · B204', photo: '', checkedOut: true, borrower: 'Inès Laurent', borrowerId: 'student-2', borrowedAt: ago(1, 14), returner: '', returnerId: '', returnedAt: '', reportReason: 'Une sonde semble endommagée.', reportedBy: 'Camille Petit', reportedAt: ago(0, 8), verifiedBy: '', verifiedAt: '' },
  { id: 'geii-003', name: 'Ampèremètre Chauvin Arnoux', room: 'Atelier GEII · A012', photo: '', checkedOut: false, borrower: '', borrowerId: '', borrowedAt: ago(4, 11), returner: 'Noah Bernard', returnerId: 'student-1', returnedAt: ago(2, 16), reportReason: '', reportedBy: '', reportedAt: '', verifiedBy: 'Camille Petit', verifiedAt: ago(2, 16) },
  { id: 'geii-004', name: 'Voltmètre de table Metrix', room: 'Laboratoire GEII · B204', photo: '', checkedOut: false, borrower: '', borrowerId: '', borrowedAt: ago(6, 10), returner: 'Lina Moreau', returnerId: 'student-3', returnedAt: ago(3, 12), reportReason: '', reportedBy: '', reportedAt: '', verifiedBy: '', verifiedAt: '' },
  { id: 'geii-005', name: 'Analyseur de réseaux vectoriel', room: 'Laboratoire RF · C108', photo: '', checkedOut: true, borrower: 'Adam Schmitt', borrowerId: 'student-4', borrowedAt: ago(2, 11), returner: '', returnerId: '', returnedAt: '', reportReason: '', reportedBy: '', reportedAt: '', verifiedBy: '', verifiedAt: '' },
  { id: 'geii-006', name: 'Alimentation stabilisée 30 V', room: 'Atelier GEII · A012', photo: '', checkedOut: false, borrower: '', borrowerId: '', borrowedAt: ago(8, 9), returner: 'Inès Laurent', returnerId: 'student-2', returnedAt: ago(5, 15), reportReason: '', reportedBy: '', reportedAt: '', verifiedBy: 'Camille Petit', verifiedAt: ago(5, 15) },
  { id: 'geii-007', name: 'Générateur de fonctions Keysight', room: 'Laboratoire GEII · B204', photo: '', checkedOut: false, borrower: '', borrowerId: '', borrowedAt: ago(9, 13), returner: 'Adam Schmitt', returnerId: 'student-4', returnedAt: ago(7, 10), reportReason: '', reportedBy: '', reportedAt: '', verifiedBy: '', verifiedAt: '' },
]

const seedAccounts: Account[] = [
  { id: 'student-1', name: 'Noah Bernard', email: 'noah.bernard@uha.fr', role: 'student', lastLoginAt: ago(0, 9), joinedAt: ago(0, 9) },
  { id: 'student-2', name: 'Inès Laurent', email: 'ines.laurent@uha.fr', role: 'student', lastLoginAt: ago(1, 14), joinedAt: ago(1, 14) },
  { id: 'student-3', name: 'Lina Moreau', email: 'lina.moreau@uha.fr', role: 'pending', lastLoginAt: ago(1), joinedAt: ago(1) },
  { id: 'student-4', name: 'Adam Schmitt', email: 'adam.schmitt@uha.fr', role: 'pending', lastLoginAt: ago(0), joinedAt: ago(0) },
  { id: 'prof-1', name: 'Camille Petit', email: 'camille.petit@uha.fr', role: 'professor', lastLoginAt: ago(0, 8), joinedAt: ago(0, 8) },
  { id: 'admin-main', name: 'Administrateur UHA', email: 'admin@uha.fr', role: 'admin', lastLoginAt: ago(0, 7), joinedAt: ago(0, 7), protectedAdmin: true },
]

const initialProtection: ProtectionSettings = {
  level: 0,
  signupEnabled: true,
  allowlistEnabled: false,
  allowlist: 'prenom.nom@uha.fr',
}
const filterReferenceTime = Date.now()
function readStorage<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key)
    return stored ? (JSON.parse(stored) as T) : fallback
  } catch {
    return fallback
  }
}

const formatDate = (value: string) => value
  ? new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
  : '—'

const errorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message
  return String(error)
}

const authErrorMessage = (error: unknown) => {
  const message = errorMessage(error).trim()
  if (/invalid login credentials/i.test(message)) return 'Adresse e-mail ou mot de passe incorrect.'
  if (/email not confirmed/i.test(message)) return 'Cette adresse doit être confirmée dans Supabase avant la connexion.'
  if (/failed to fetch|fetch failed|network/i.test(message)) return 'Connexion au serveur Supabase impossible. Vérifie l’URL, la clé publique et ta connexion Internet.'
  if (!message || message === '{}' || message === '[object Object]') {
    const details = typeof error === 'object' && error !== null ? error as Record<string, unknown> : {}
    const name = error instanceof Error ? error.name : typeof details.name === 'string' ? details.name : ''
    const status = details.status ?? details.statusCode ?? details.status_code
    const code = details.code
    const diagnostics = [
      name && name !== 'Error' ? name : '',
      typeof status === 'number' || typeof status === 'string' ? `HTTP ${status}` : '',
      typeof code === 'string' ? `code ${code}` : '',
    ].filter(Boolean).join(' · ')
    return `Supabase n’a pas fourni le détail de l’erreur${diagnostics ? ` (${diagnostics})` : ''}. Vérifie l’utilisateur dans Authentication → Users et le fournisseur Email.`
  }
  return message
}

const functionErrorMessage = async (error: unknown) => {
  if (typeof error === 'object' && error !== null && 'context' in error) {
    const context = error.context
    if (context instanceof Response) {
      const body = await context.clone().json().catch(() => undefined) as Record<string, unknown> | undefined
      if (typeof body?.error === 'string') return body.error
      if (typeof body?.message === 'string') return body.message
      return `Erreur HTTP ${context.status}. ${errorMessage(error)}`
    }
  }
  return errorMessage(error)
}

const roleNames: Record<string, string> = {
  invited: 'Invité', pending: 'En attente', student: 'Étudiant', professor: 'Professeur', admin: 'Administrateur', blocked: 'Bloqué',
}

function App() {
  const [activeTab, setActiveTab] = useState<TabId>('add')
  const [items, setItems] = useState<Equipment[]>(() => readStorage('uha-items', seedItems))
  const [accounts, setAccounts] = useState<Account[]>(() => readStorage('uha-accounts', seedAccounts).filter((account) => account.role !== 'invited'))
  const [bugReports, setBugReports] = useState<BugReport[]>(() => readStorage('uha-bug-reports', []))
  const [blockedEmails, setBlockedEmails] = useState<string[]>(() => readStorage('uha-blocked-emails', []))
  const [settings, setSettings] = useState<ProtectionSettings>(() => readStorage('uha-settings', initialProtection))
  const [knownRooms, setKnownRooms] = useState<string[]>(() => readStorage('uha-rooms', [...new Set(seedItems.map((item) => item.room))]))
  const [equipmentNames, setEquipmentNames] = useState<string[]>(() => readStorage('uha-equipment-names', [...new Set(seedItems.map((item) => item.name))]))
  const [role, setRole] = useState<Role>('admin')
  const [activeName, setActiveName] = useState('Camille Petit')
  const [search, setSearch] = useState('')
  const [accountRoleFilter, setAccountRoleFilter] = useState('all')
  const [roomFilter, setRoomFilter] = useState('Toutes les salles')
  const [statusFilter, setStatusFilter] = useState('Tous les états')
  const [activityFilter, setActivityFilter] = useState('Toutes les activités')
  const [dateRangeFilter, setDateRangeFilter] = useState('Tout temps')
  const [photo, setPhoto] = useState('')
  const [newName, setNewName] = useState('')
  const [newRoom, setNewRoom] = useState('')
  const [newNote, setNewNote] = useState('')
  const [editName, setEditName] = useState('')
  const [editRoom, setEditRoom] = useState('')
  const [editNote, setEditNote] = useState('')
  const [reportReason, setReportReason] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [toast, setToast] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured)
  const [hostedReady, setHostedReady] = useState(!isSupabaseConfigured)
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authName, setAuthName] = useState('')
  const [creatingAccount, setCreatingAccount] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authDialogOpen, setAuthDialogOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [bugDialogOpen, setBugDialogOpen] = useState(false)
  const [bugMessage, setBugMessage] = useState('')
  const [bugSubmitting, setBugSubmitting] = useState(false)
  const [identityName, setIdentityName] = useState('')
  const [identityError, setIdentityError] = useState('')

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3200)
  }

  const applyRole = (nextRole: Role) => {
    setRole(nextRole)
    if (nextRole !== 'admin' && nextRole !== 'professor' && (activeTab === 'accounts' || activeTab === 'protection')) setActiveTab('logs')
  }

  useEffect(() => {
    if (isSupabaseConfigured) return
    localStorage.setItem('uha-items', JSON.stringify(items))
    localStorage.setItem('uha-accounts', JSON.stringify(accounts))
    localStorage.setItem('uha-bug-reports', JSON.stringify(bugReports))
    localStorage.setItem('uha-blocked-emails', JSON.stringify(blockedEmails))
    localStorage.setItem('uha-settings', JSON.stringify(settings))
    localStorage.setItem('uha-rooms', JSON.stringify(knownRooms))
    localStorage.setItem('uha-equipment-names', JSON.stringify(equipmentNames))
  }, [items, accounts, bugReports, blockedEmails, settings, knownRooms, equipmentNames])

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthReady(true)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let cancelled = false
    const loadHostedData = async () => {
      setHostedReady(false)
      const [itemResult, settingsResult, roomsResult, namesResult] = await Promise.all([
        client.from('inventory_items').select('*').order('created_at', { ascending: false }),
        client.from('app_settings').select('key, value'),
        client.from('rooms').select('name').order('name'),
        client.from('equipment_names').select('name').order('name'),
      ])
      const profileResult = session
        ? await client.from('profiles').select('role, full_name, verified').eq('id', session.user.id).maybeSingle()
        : null
      const accountResult = session
        ? await client.from('profiles').select('id, full_name, email, role, last_sign_in_at, protected_admin')
        : null
      const blockedResult = session && role === 'admin'
        ? await client.from('blocked_emails').select('email')
        : null
      const bugReportsResult = session && role === 'admin'
        ? await client.from('bug_reports').select('id, reporter_name, message, created_at, resolved_at').order('created_at', { ascending: false }).limit(100)
        : null
      if (cancelled) return
      const values = Object.fromEntries((settingsResult.data || []).map((entry) => [entry.key, entry.value]))
      const level = Number(values.level ?? initialProtection.level)
      if (settingsResult.data?.length) setSettings((current) => ({ ...current, ...values }))
      if (!session) {
        setRole('invited')
        setActiveTab((current) => current === 'accounts' || current === 'protection' ? 'logs' : current)
        setActiveName('Visiteur UHA')
      }
      if (profileResult?.data) {
        const nextRole = profileResult.data.role as Role
        const deniedByLevel = nextRole === 'blocked'
          || (level >= 4 && nextRole !== 'admin')
          || (level >= 3 && nextRole !== 'admin' && nextRole !== 'professor')
          || (level >= 2 && nextRole !== 'admin' && (!profileResult.data.verified || nextRole === 'invited' || nextRole === 'pending'))
        if (deniedByLevel) {
          setHostedReady(true)
          setAuthError('Votre rôle ne permet pas l’accès avec le niveau de protection actuel.')
          await client.auth.signOut()
          return
        }
        setRole(nextRole)
        if (nextRole !== 'admin' && nextRole !== 'professor') {
          setActiveTab((current) => current === 'accounts' || current === 'protection' ? 'logs' : current)
        }
        setActiveName(profileResult.data.full_name || session?.user.email || 'Utilisateur')
      }
      if (itemResult.data) setItems(await Promise.all(itemResult.data.map(async (row) => {
        const photoPath = row.photo_url || ''
        const { data: signedPhoto } = photoPath
          ? await client.storage.from('item-photos').createSignedUrl(photoPath, 3600)
          : { data: null }
        return {
          id: row.id, name: row.name || '?', room: row.room || '?', photo: signedPhoto?.signedUrl || '', photoPath,
          note: row.note || '', addedBy: row.added_by || '', addedById: row.added_by_id || '',
          checkedOut: row.status === 'borrowed', borrower: row.borrower || '', borrowerId: row.borrower_id || '',
          borrowedAt: row.borrowed_at || '', returner: row.returner || '', returnerId: row.returner_id || '',
          returnedAt: row.returned_at || '', reportReason: row.report_reason || '', reportedBy: row.reported_by || '',
          reportedAt: row.reported_at || '', verifiedBy: row.verified_by || '', verifiedAt: row.verified_at || '',
        }
      })))
      if (accountResult?.data) setAccounts(accountResult.data.filter((account) => account.role !== 'invited').map((account) => ({
        id: account.id, name: account.full_name || 'Sans nom', email: account.email || '',
        role: account.role as Role, lastLoginAt: account.last_sign_in_at, joinedAt: account.last_sign_in_at || '', protectedAdmin: account.protected_admin,
      })))
      if (blockedResult?.data) setBlockedEmails(blockedResult.data.map((entry) => entry.email))
      if (bugReportsResult?.data) setBugReports(bugReportsResult.data)
      if (roomsResult.data) setKnownRooms(roomsResult.data.map((room) => room.name))
      if (namesResult.data) setEquipmentNames(namesResult.data.map((entry) => entry.name))
      setHostedReady(true)
    }
    void loadHostedData().catch(() => {
      if (!cancelled) {
        setHostedReady(true)
        notify('Connexion aux données impossible. Vérifiez le schéma Supabase.')
      }
    })
    return () => { cancelled = true }
  }, [session, role])

  const rooms = useMemo(() => ['Toutes les salles', ...new Set([...knownRooms, ...items.map((item) => item.room).filter(Boolean)])], [items, knownRooms])
  const checkedOutItems = items.filter((item) => item.checkedOut)
  const pendingCount = accounts.filter((account) => account.role === 'pending').length
  const isAdmin = role === 'admin'
  const isPrimaryAdmin = Boolean(session && accounts.some((account) => account.id === session.user.id && account.protectedAdmin))
  const isProfessor = role === 'professor'
  const hasManagementAccess = isAdmin || isProfessor
  const visibleTabs = tabs.filter(({ id }) => hasManagementAccess || (id !== 'accounts' && id !== 'protection'))
  const canModerate = isAdmin || isProfessor || (activeTab === 'borrowed' && role !== 'blocked')
  const canBorrow = role !== 'blocked'
  const activeTabInfo = tabs.find((tab) => tab.id === activeTab)!
  const visibleItems = useMemo(() => items.filter((item) => {
    const query = search.trim().toLocaleLowerCase('fr')
    const matchesSearch = !query || [item.name, item.room, item.borrower, item.returner].some((value) => value.toLocaleLowerCase('fr').includes(query))
    const matchesRoom = roomFilter === 'Toutes les salles' || item.room === roomFilter
    const matchesStatus = statusFilter === 'Tous les états' || (statusFilter === 'Pris' ? item.checkedOut : !item.checkedOut)
    const matchesActivity = activityFilter === 'Toutes les activités'
      || (activityFilter === 'Non vérifié' && !item.verifiedBy && !item.reportReason)
      || (activityFilter === 'Vérifié' && Boolean(item.verifiedBy))
      || (activityFilter === 'Signalé' && Boolean(item.reportReason))
    const movementDate = item.checkedOut ? item.borrowedAt : item.returnedAt || item.borrowedAt
    const movementAge = movementDate ? filterReferenceTime - new Date(movementDate).getTime() : Number.POSITIVE_INFINITY
    const matchesDateRange = dateRangeFilter === 'Tout temps' || (movementAge >= 0 && movementAge <= 24 * 60 * 60 * 1000)
    const isOwner = item.borrowerId === session?.user.id || item.returnerId === session?.user.id
      || item.borrower === activeName || item.returner === activeName
    return matchesSearch && matchesRoom && matchesStatus && matchesActivity && matchesDateRange && (canModerate || isOwner)
  }), [items, search, roomFilter, statusFilter, activityFilter, dateRangeFilter, canModerate, session, activeName])

  const updateHostedItem = async (item: Equipment, create = false, actorSession: Session | null = session) => {
    if (!supabase || !actorSession) return
    let photoPath = item.photoPath || ''
    if (item.photo.startsWith('data:image/')) {
      const [metadata, encoded] = item.photo.split(',')
      const mimeType = metadata.match(/data:([^;]+)/)?.[1] || 'image/jpeg'
      const fileExtension = mimeType.split('/')[1] || 'jpg'
      const binary = atob(encoded || '')
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
      photoPath = `${actorSession.user.id}/${item.id}.${fileExtension}`
      const { error: uploadError } = await supabase.storage.from('item-photos').upload(photoPath, bytes.buffer as ArrayBuffer, { contentType: mimeType, upsert: true })
      if (uploadError) {
        notify(`Photo non enregistrée : ${uploadError.message}`)
        return
      }
    }
    const values = {
      id: item.id,
      name: item.name,
      room: item.room,
      note: item.note || '',
      added_by: item.addedBy || '',
      added_by_id: item.addedById || null,
      photo_url: photoPath || null,
      status: item.checkedOut ? 'borrowed' : 'stored',
      borrower: item.borrower,
      borrower_id: item.borrowerId || null,
      borrowed_at: item.borrowedAt || null,
      returner: item.returner,
      returner_id: item.returnerId || null,
      returned_at: item.returnedAt || null,
      report_reason: item.reportReason,
      reported_by: item.reportedBy,
      reported_at: item.reportedAt || null,
      verified_by: item.verifiedBy,
      verified_at: item.verifiedAt || null,
    }
    const result = create
      ? await supabase.from('inventory_items').insert(values)
      : await supabase.from('inventory_items').update(values).eq('id', item.id)
    const { error } = result
    if (error) notify(`Enregistrement refusé : ${error.message}`)
  }

  const uploadPhoto = async (file: File) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Lecture de la photo impossible.'))
    reader.readAsDataURL(file)
  })

  const handlePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      notify('Choisissez une image JPG, PNG ou WEBP.')
      input.value = ''
      return
    }
    if (file.size > 5_000_000) {
      notify('La photo doit faire moins de 5 Mo.')
      input.value = ''
      return
    }
    try {
      const preview = await uploadPhoto(file)
      setPhoto(preview)
    } catch {
      notify('La photo n’a pas pu être lue.')
    }
    input.value = ''
  }

  const performAddItem = async (actorName = activeName, actorSession: Session | null = session) => {
    if (role === 'blocked') return
    const borrowedAt = new Date().toISOString()
    const nextItem: Equipment = {
      id: crypto.randomUUID(), name: newName.trim() || '?', room: newRoom.trim() || '?', photo,
      checkedOut: true, borrower: actorName, borrowerId: actorSession?.user.id || (role === 'student' ? 'student-1' : ''),
      borrowedAt, returner: '', returnerId: '', returnedAt: '', reportReason: '',
      reportedBy: '', reportedAt: '', verifiedBy: '', verifiedAt: '', note: newNote.trim(), addedBy: actorName, addedById: actorSession?.user.id || '',
    }
    setItems((current) => [nextItem, ...current])
    await updateHostedItem(nextItem, true, actorSession)
    setNewName('')
    setNewRoom('')
    setNewNote('')
    setPhoto('')
    setActiveTab('borrowed')
    notify('Matériel ajouté et enregistré comme pris.')
  }

  const performBorrowItem = async (item: Equipment, actorName = activeName, actorSession: Session | null = session) => {
    const nextItem = { ...item, checkedOut: true, borrower: actorName, borrowerId: actorSession?.user.id || (role === 'student' ? 'student-1' : ''), borrowedAt: new Date().toISOString(), returner: '', returnerId: '', returnedAt: '', verifiedBy: '', verifiedAt: '' }
    setItems((current) => current.map((entry) => entry.id === item.id ? nextItem : entry))
    await updateHostedItem(nextItem, false, actorSession)
    notify(`${item.name} est maintenant indiqué comme pris.`)
  }

  const performReturnItem = async (item: Equipment, actorName = activeName, actorSession: Session | null = session) => {
    if (role === 'blocked') return
    const nextItem = { ...item, checkedOut: false, returner: actorName, returnerId: actorSession?.user.id || '', returnedAt: new Date().toISOString() }
    setItems((current) => current.map((entry) => entry.id === item.id ? nextItem : entry))
    await updateHostedItem(nextItem, false, actorSession)
    notify(`${item.name} est indiqué comme rangé.`)
  }

  const isCurrentBorrower = (item: Equipment) => session
    ? item.borrowerId === session.user.id
    : item.borrower === activeName

  const editItem = (item: Equipment) => {
    if (!item.checkedOut || !isCurrentBorrower(item)) return
    setEditName(item.name)
    setEditRoom(item.room)
    setEditNote(item.note || '')
    setModal({ type: 'edit', itemId: item.id })
  }

  const saveItemEdits = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (modal?.type !== 'edit') return
    const item = items.find((entry) => entry.id === modal.itemId)
    if (!item || !item.checkedOut || !isCurrentBorrower(item)) return
    const updatedItem = { ...item, name: editName.trim() || '?', room: editRoom.trim() || '?', note: editNote.trim() }
    setItems((current) => current.map((entry) => entry.id === updatedItem.id ? updatedItem : entry))
    await updateHostedItem(updatedItem)
    setModal(null)
    notify('Informations modifiées. La date d’emprunt reste inchangée.')
  }

  const requestAction = (action: 'add' | 'borrow' | 'return', itemId?: string) => {
    if (!canBorrow) return
    if (!session && role === 'invited') {
      if (isSupabaseConfigured && settings.level > 0) {
        setCreatingAccount(false)
        setAuthDialogOpen(true)
        return
      }
      setIdentityName('')
      setIdentityError('')
      setModal({ type: 'identity', action, itemId })
      return
    }
    if (action === 'add') void performAddItem()
    else {
      const item = items.find((entry) => entry.id === itemId)
      if (!item) return
      if (action === 'borrow') void performBorrowItem(item)
      else void performReturnItem(item)
    }
  }

  const borrowItem = (item: Equipment) => requestAction('borrow', item.id)
  const returnItem = (item: Equipment) => requestAction('return', item.id)

  const handleAddItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    requestAction('add')
  }

  const submitGuestIdentity = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = identityName.trim()
    if (!name || modal?.type !== 'identity') return
    const action = modal
    if (!supabase) {
      setActiveName(name)
      setModal(null)
      if (action.action === 'add') await performAddItem(name, null)
      else {
        const item = items.find((entry) => entry.id === action.itemId)
        if (item && action.action === 'borrow') await performBorrowItem(item, name, null)
        if (item && action.action === 'return') await performReturnItem(item, name, null)
      }
      return
    }
    setIdentityError('')
    const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { full_name: name } } })
    if (error) {
      setIdentityError(error.message)
      return
    }
    if (!data.session) {
      setIdentityError('La session invitée n’a pas pu être créée.')
      return
    }
    setActiveName(name)
    applyRole('invited')
    setModal(null)
    if (action.action === 'add') await performAddItem(name, data.session)
    else {
      const item = items.find((entry) => entry.id === action.itemId)
      if (item && action.action === 'borrow') await performBorrowItem(item, name, data.session)
      if (item && action.action === 'return') await performReturnItem(item, name, data.session)
    }
  }

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!modal || !reportReason.trim()) return
    const item = items.find((entry) => entry.id === modal.itemId)
    if (!item) return
    const nextItem = { ...item, reportReason: reportReason.trim(), reportedBy: activeName, reportedAt: new Date().toISOString(), verifiedBy: '', verifiedAt: '' }
    setItems((current) => current.map((entry) => entry.id === item.id ? nextItem : entry))
    await updateHostedItem(nextItem)
    setModal(null)
    setReportReason('')
    notify('Le signalement a été ajouté au journal.')
  }

  const verifyItem = async (item: Equipment) => {
    if (!canModerate) return
    const nextItem = { ...item, reportReason: '', reportedBy: '', reportedAt: '', verifiedBy: activeName, verifiedAt: new Date().toISOString() }
    setItems((current) => current.map((entry) => entry.id === item.id ? nextItem : entry))
    await updateHostedItem(nextItem)
    notify('Matériel vérifié, état mis à jour.')
  }

  const deleteItem = async () => {
    if (modal?.type !== 'delete') return
    const item = items.find((entry) => entry.id === modal.itemId)
    if (!item) return
    const isOwner = item.borrower === activeName || item.returner === activeName
    if (!isAdmin && !isProfessor && !(canBorrow && isOwner)) return
    if (supabase && session) {
      const { error } = await supabase.from('inventory_items').delete().eq('id', item.id)
      if (error) {
        notify(`Suppression refusée : ${error.message}`)
        return
      }
    }
    setItems((current) => current.filter((entry) => entry.id !== item.id))
    setModal(null)
    notify('Entrée supprimée du journal.')
  }

  const deleteAccount = async (accountId: string) => {
    if (!isAdmin) return
    const account = accounts.find((entry) => entry.id === accountId)
    if (!account || account.protectedAdmin || account.id === session?.user.id) return
    if (supabase) {
      if (!session) {
        notify('Votre session a expiré. Reconnectez-vous puis réessayez.')
        return
      }
      const { error } = await supabase.functions.invoke('delete-user', {
        body: { userId: accountId },
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      if (error) {
        notify(`Suppression refusée : ${await functionErrorMessage(error)}`)
        return
      }
    }
    setAccounts((current) => current.filter((entry) => entry.id !== accountId))
    setModal(null)
    notify('Compte supprimé.')
  }

  const submitBugReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const message = bugMessage.trim()
    if (message.length < 8 || bugSubmitting) return
    setBugSubmitting(true)
    const report = {
      reporter_name: activeName || 'Visiteur UHA',
      reporter_id: session?.user.id || null,
      message,
    }
    try {
      if (supabase) {
        if (isAdmin) {
          const { data, error } = await supabase.from('bug_reports').insert(report)
            .select('id, reporter_name, message, created_at, resolved_at').single()
          if (error) throw error
          if (data) setBugReports((current) => [data, ...current])
        } else {
          const { error } = await supabase.from('bug_reports').insert(report)
          if (error) throw error
        }
      } else {
        setBugReports((current) => [{
          id: crypto.randomUUID(), ...report, created_at: new Date().toISOString(), resolved_at: null,
        }, ...current])
      }
      setBugMessage('')
      setBugDialogOpen(false)
      notify('Signalement envoyé à l’administrateur.')
    } catch (error) {
      notify(`Impossible d’envoyer le signalement : ${errorMessage(error)}`)
    } finally {
      setBugSubmitting(false)
    }
  }

  const toggleBugReportResolved = async (report: BugReport) => {
    if (!isAdmin) return
    const resolvedAt = report.resolved_at ? null : new Date().toISOString()
    if (supabase) {
      const { error } = await supabase.from('bug_reports').update({ resolved_at: resolvedAt }).eq('id', report.id)
      if (error) {
        notify(`Impossible de modifier le signalement : ${error.message}`)
        return
      }
    }
    setBugReports((current) => current.map((entry) => entry.id === report.id ? { ...entry, resolved_at: resolvedAt } : entry))
  }

  const updateRole = async (accountId: string, nextRole: Role) => {
    const account = accounts.find((entry) => entry.id === accountId)
    if (!account) return
    if (nextRole === 'invited') {
      notify('Le rôle invité est réservé aux sessions anonymes.')
      return
    }
    if (!isAdmin && !(isProfessor && account.role === 'pending' && nextRole === 'student')) return
    if (supabase && session && account.role !== nextRole) {
      if (account.id === session.user.id) {
        notify('Vous ne pouvez pas modifier votre propre rôle.')
        return
      }
      if (account.protectedAdmin) {
        notify('Le rôle du premier administrateur ne peut pas être modifié.')
        return
      }
      if ((account.role === 'admin' || nextRole === 'admin') && !isPrimaryAdmin) {
        notify('Seul le premier administrateur peut gérer les rôles administrateur.')
        return
      }
    }
    if (supabase) {
      const { error } = await supabase.from('profiles').update({ role: nextRole, verified: nextRole === 'student' }).eq('id', accountId)
      if (error) {
        notify(`Modification refusée : ${error.message}`)
        return
      }
    }
    setAccounts((current) => current.map((entry) => entry.id === accountId ? { ...entry, role: nextRole } : entry))
  }

  const updateProtection = async (changes: Partial<ProtectionSettings>) => {
    if (!isAdmin && !isProfessor) return
    const next = { ...settings, ...changes }
    if (!isAdmin && next.level > 3) return
    setSettings(next)
    const client = supabase
    if (client) {
      const writes = Object.entries(changes).map(([key, value]) => client.from('app_settings').upsert({ key, value }))
      const results = await Promise.all(writes)
      if (results.some(({ error }) => error)) notify('Paramètre non enregistré. Vérifiez vos droits Supabase.')
    }
    notify('Paramètres de protection enregistrés.')
  }

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthError('')
    if (!supabase) {
      setAuthError('Connexion indisponible en mode démo. Configurez les variables Supabase pour créer un compte.')
      return
    }
    try {
      const result = creatingAccount
        ? await supabase.auth.signUp({ email: authEmail, password: authPassword, options: { data: { full_name: authName } } })
        : await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword })
      if (result.error) setAuthError(authErrorMessage(result.error))
      else if (result.data.session) {
        setAuthError('')
        setAuthDialogOpen(false)
      } else if (creatingAccount) setAuthError('Désactive la confirmation par e-mail dans Authentication → Providers → Email, côté Supabase.')
    } catch (error) {
      setAuthError(authErrorMessage(error))
    }
  }

  const signInAsGuest = async () => {
    if (!supabase || settings.level !== 0) return
    setAuthError('')
    const { error } = await supabase.auth.signInAnonymously({ options: { data: { full_name: authName.trim() || 'Invité UHA' } } })
    if (error) setAuthError(error.message)
  }

  const exportCsv = () => {
    const headers = ['État', 'Matériel', 'Salle', 'Emprunteur', 'Date emprunt', 'Rangeur', 'Date rangement', 'Signalement']
    const lines = visibleItems.map((item) => [item.checkedOut ? 'Pris' : 'Rangé', item.name, item.room, item.borrower, item.borrowedAt, item.returner, item.returnedAt, item.reportReason].map((cell) => `"${cell.replaceAll('"', '""')}"`).join(';'))
    const blob = new Blob(['\ufeff' + [headers.join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'journal-materiel-uha.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  if (isSupabaseConfigured && !authReady) return <div className="screen-state">Connexion à Supabase…</div>
  if (isSupabaseConfigured && !session && settings.level > 0) return (
    <main className="auth-screen">
      <div className="auth-card">
        <BrandMark />
        <p className="eyebrow">ESPACE MATÉRIEL · UHA</p>
        <h1>{creatingAccount ? 'Créer un compte' : 'Bon retour parmi nous'}</h1>
        <p className="auth-intro">Connectez-vous pour suivre les prêts et les retours du matériel.</p>
        <p className="test-disclaimer">Projet expérimental et non officiel réalisé par un étudiant de GEII. Les données peuvent être inexactes ou perdues; la disponibilité n’est pas garantie.</p>
        <form onSubmit={signIn} className="auth-form">
          {creatingAccount && <label>Nom complet<input required value={authName} onChange={(event) => setAuthName(event.target.value)} autoComplete="name" /></label>}
          <label>Adresse e-mail<input required type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} autoComplete="email" /></label>
          <label>Mot de passe<input required minLength={8} type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} autoComplete={creatingAccount ? 'new-password' : 'current-password'} /></label>
          {authError && <p className="auth-error" role="alert">{authError}</p>}
          <button className="button button-primary auth-submit" type="submit">{creatingAccount ? 'Créer mon compte' : 'Se connecter'} <ArrowDownUp size={16} /></button>
        </form>
        {settings.level === 0 && <div className="guest-access"><label>Votre nom pour les emprunts<input value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder="Prénom et nom" /></label><button className="button button-secondary" type="button" onClick={() => void signInAsGuest()}>Continuer comme invité</button></div>}
        <button className="text-button auth-switch" onClick={() => { setCreatingAccount((current) => !current); setAuthError('') }}>
          {creatingAccount ? 'Déjà un compte ? Se connecter' : 'Première visite ? Créer un compte'}
        </button>
      </div>
    </main>
  )
  if (isSupabaseConfigured && !hostedReady) return <div className="screen-state">Chargement du matériel…</div>
  const roleOptions: Role[] = ['pending', 'student', 'professor', 'admin', 'blocked']
  const editingItem = modal?.type === 'edit' ? items.find((item) => item.id === modal.itemId) : undefined
  const visibleBorrowedItems = checkedOutItems
    .filter((item) => roomFilter === 'Toutes les salles' || item.room === roomFilter)
    .filter((item) => isAdmin || isProfessor || isCurrentBorrower(item))
  const isVisibleLog = (item: Equipment) => canModerate
    || item.borrowerId === session?.user.id || item.returnerId === session?.user.id
    || item.borrower === activeName || item.returner === activeName

  return <div className={`app-shell role-${role}`}>
    <main className="main-area">
      <header className="topbar">
        <div className="brand-with-help"><BrandMark /><button className="test-help-button" type="button" title="À propos de UHAmateriel" aria-label="À propos de UHAmateriel" onClick={() => setAboutOpen(true)}><CircleHelp size={17} /></button></div>
        <div className="topbar-actions">
          <span className={`mode-chip ${isSupabaseConfigured ? 'mode-live' : ''}`}><span />{isSupabaseConfigured ? 'Connecté' : 'Mode démo'}</span>
          <button className="button button-secondary bug-report-trigger" onClick={() => setBugDialogOpen(true)}><Bug size={15} /> Signaler un bug</button>
          <div className="profile-wrap">
            <div className="profile-text"><b>{session?.user.email || activeName}</b><span>{roleNames[role]}</span></div>
            {(role === 'invited' || !session) && <button className="button button-primary login-button" onClick={() => { setCreatingAccount(false); setAuthError(''); setAuthDialogOpen(true) }}><LogIn size={15} /> Connexion</button>}
            {!isSupabaseConfigured && <select className="role-preview-select" aria-label="Simuler un rôle" value={role} onChange={(event) => {
                const nextRole = event.target.value as Role
                applyRole(nextRole)
                const account = accounts.find((entry) => entry.role === nextRole)
                setActiveName(account?.name || (nextRole === 'admin' ? 'Camille Petit' : 'Visiteur UHA'))
              }}>
                {roleOptions.map((option) => <option key={option} value={option}>{roleNames[option]}</option>)}
              </select>}
          </div>
        </div>
      </header>
      <div className="site-test-banner" role="note"><CircleAlert size={15} /><span><b>PROJET EXPÉRIMENTAL · NON OFFICIEL</b> Réalisé par un étudiant de GEII. Ce site n’est pas un service officiel de l’UHA; les données et la disponibilité ne sont pas garanties.</span></div>
      <nav className="top-nav" aria-label="Navigation principale">
        {visibleTabs.map(({ id, label, icon: Icon }) => <button key={id} className={`top-nav-item ${activeTab === id ? 'top-nav-item-active' : ''}`} onClick={() => setActiveTab(id)}>
          <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
          {id === 'borrowed' && visibleBorrowedItems.length > 0 && <span className="top-nav-count">{visibleBorrowedItems.length}</span>}
          {id === 'accounts' && pendingCount > 0 && <span className="top-nav-count top-nav-count-warm">{pendingCount}</span>}
        </button>)}
      </nav>

      <div className="page-content">
        <section className={`page-heading ${activeTab === 'add' ? 'page-heading-add' : ''}`}><h1>{activeTabInfo.label}</h1></section>

        {activeTab === 'logs' && <>
          <section className="panel log-panel">
            <div className="panel-header"><div><p>{visibleItems.length} entrées affichées</p></div><button className="button button-secondary" onClick={exportCsv}><Download size={16} /> Exporter CSV</button></div>
            <div className="table-toolbar"><label className="search-box"><Search size={16} /><input placeholder="Rechercher un matériel, une salle…" value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label><div className="toolbar-filters"><label className="filter-select"><select aria-label="Filtrer par activité" value={activityFilter} onChange={(event) => setActivityFilter(event.target.value)}><option>Toutes les activités</option><option>Non vérifié</option><option>Vérifié</option><option>Signalé</option></select><ChevronDown size={14} /></label><label className="filter-select"><select aria-label="Filtrer par état" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>Tous les états</option><option>Pris</option><option>Rangé</option></select><ChevronDown size={14} /></label><label className="filter-select"><select aria-label="Filtrer par période" value={dateRangeFilter} onChange={(event) => setDateRangeFilter(event.target.value)}><option>Tout temps</option><option>Moins de 24 h</option></select><ChevronDown size={14} /></label><label className="filter-select"><Filter size={15} /><select aria-label="Filtrer par salle" value={roomFilter} onChange={(event) => setRoomFilter(event.target.value)}>{rooms.map((room) => <option key={room}>{room}</option>)}</select><ChevronDown size={14} /></label></div></div>
            <div className="table-wrap"><table className="equipment-table"><thead><tr><th>ÉTAT</th><th>MATÉRIEL</th><th>SALLE</th><th>EMPRUNTEUR</th><th>RANGEUR</th><th>NOTE</th><th>ACTIVITÉ</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
              {visibleItems.filter(isVisibleLog).map((item) => <tr key={item.id} className={item.reportReason ? 'row-reported' : ''}>
                <td><span className={`status-pill ${item.checkedOut ? 'status-out' : item.reportReason ? 'status-alert' : 'status-stored'}`}><i />{item.checkedOut ? 'Pris' : item.reportReason ? 'Signalé' : 'Rangé'}</span></td>
                <td><div className="item-cell"><div className={`item-thumb ${item.photo ? 'has-photo' : ''}`}>{item.photo ? <img src={item.photo} alt="" /> : <Boxes size={19} />}</div><span><b>{item.name}</b><small>#{item.id.slice(0, 8)}</small></span></div></td>
                <td><span className="room-cell"><DoorOpen size={14} />{item.room}</span></td>
                <td><span className="person-date-cell">{item.borrower ? <><b>{item.borrower}</b><small>{formatDate(item.borrowedAt)}</small></> : <span className="muted">—</span>}</span></td>
                <td><span className="person-date-cell">{!item.checkedOut && item.returner ? <><b>{item.returner}</b><small>{formatDate(item.returnedAt)}</small></> : <span className="muted">—</span>}</span></td>
                <td><span className="note-cell"><b>{item.addedBy || item.borrower || '—'}</b><small>{item.note || 'Aucun message à l’ajout.'}</small>{item.reportReason && <small className="note-report">Signalement · {item.reportedBy}: {item.reportReason}</small>}</span></td>
                <td>{item.reportReason ? <button className="activity-flag" title={item.reportReason} onClick={() => notify(`${item.reportedBy} · ${formatDate(item.reportedAt)} — ${item.reportReason}`)}><ShieldAlert size={15} /> Signalé</button> : item.verifiedBy ? <span className="activity-verified"><CheckCircle2 size={15} /> Vérifié</span> : <span className="muted">Aucune</span>}</td>
                <td><div className="row-actions">
                  {!item.checkedOut && canBorrow && <button className="action-button action-borrow" title="Emprunter" onClick={() => void borrowItem(item)}><PackageCheck size={16} /></button>}
                  {item.checkedOut && canBorrow && (item.borrower === activeName || (role === 'invited' && settings.level === 0) || canModerate) && <button className="action-button action-return" title="Marquer comme rangé" onClick={() => void returnItem(item)}><Check size={16} /></button>}
                  {canModerate && <button className="action-button" title="Signaler" onClick={() => { setModal({ type: 'report', itemId: item.id }); setReportReason(item.reportReason) }}><CircleAlert size={16} /></button>}
                  {canModerate && <button className="action-button action-verify" title="Vérifier" onClick={() => void verifyItem(item)}><CheckCircle2 size={16} /></button>}
                  {(isAdmin || (canBorrow && (item.borrower === activeName || item.returner === activeName))) && <button className="action-button action-delete" title="Supprimer" onClick={() => setModal({ type: 'delete', itemId: item.id })}><Trash2 size={15} /></button>}
                  {!canModerate && !item.checkedOut && <button className="action-button action-borrow" title="Emprunter ce matériel" onClick={() => void borrowItem(item)}><Plus size={16} /></button>}
                </div></td>
              </tr>)}
            </tbody></table>
            {visibleItems.length === 0 && <div className="empty-state"><Search size={24} /><b>Aucun matériel trouvé</b><span>Essayez un autre mot-clé ou filtre.</span></div>}
            </div>
            <div className="table-footer"><span>Affichage de <b>{visibleItems.length}</b> sur {items.length} éléments</span><span className="sync-note"><Activity size={13} /> {isSupabaseConfigured ? 'Synchronisé avec Supabase' : 'Enregistré sur cet appareil'}</span></div>
          </section>
        </>}

        {activeTab === 'add' && <div className="add-layout">
          <section className="panel add-panel">
            <form onSubmit={handleAddItem} className="add-form">
              <label className={`photo-dropzone ${photo ? 'photo-selected' : ''}`}>
                <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Photo du matériel" onChange={(event) => void handlePhoto(event)} />
                <div className="photo-preview">{photo ? <img src={photo} alt="Aperçu du matériel" /> : <ImagePlus size={52} strokeWidth={1.4} />}</div>
                <span className="photo-invite"><b>{photo ? 'Photo prête' : 'Photo du matériel'}</b><span>Cliquer ou toucher pour choisir une image</span></span>
              </label>
              <div className="form-footer"><button className="button button-primary" type="submit" disabled={!canBorrow}><Plus size={17} /> Ajouter le matériel pris</button></div>
              <div className="form-grid"><label>Nom du matériel <span className="optional">Facultatif</span><input list="equipment-suggestions" placeholder="Ex. Multimètre Fluke 117" value={newName} onChange={(event) => setNewName(event.target.value)} /><datalist id="equipment-suggestions">{equipmentNames.map((name) => <option key={name} value={name} />)}</datalist></label><label>Salle de prise <span className="optional">Facultatif</span><input list="room-suggestions" placeholder="Ex. Atelier GEII · A012" value={newRoom} onChange={(event) => setNewRoom(event.target.value)} /><datalist id="room-suggestions">{knownRooms.map((room) => <option key={room} value={room} />)}</datalist></label></div>
              <label className="note-input-label">Message d’ajout <span className="optional">Facultatif</span><textarea rows={2} placeholder="Précision utile sur l’emprunt ou le matériel…" value={newNote} onChange={(event) => setNewNote(event.target.value)} /></label>
            </form>
          </section>
        </div>}

        {activeTab === 'borrowed' && <section className="panel borrowed-panel">
          <div className="panel-header"><div><p>{visibleBorrowedItems.length} équipement{visibleBorrowedItems.length === 1 ? '' : 's'} en circulation</p></div><label className="filter-select"><Filter size={15} /><select value={roomFilter} onChange={(event) => setRoomFilter(event.target.value)}>{rooms.map((room) => <option key={room}>{room}</option>)}</select><ChevronDown size={14} /></label></div>
          <div className="borrowed-list">{visibleBorrowedItems.map((item) => <article className="borrowed-item" key={item.id}>
            <div className={`borrowed-photo ${item.photo ? 'has-photo' : ''}`}>{item.photo ? <img src={item.photo} alt="" /> : <Boxes size={23} />}</div>
            <div className="borrowed-info"><div className="borrowed-title"><h3>{item.name}</h3><span className="status-pill status-out"><i />Pris</span>{isCurrentBorrower(item) && <button className="button button-secondary item-edit-button" onClick={() => editItem(item)}><Pencil size={14} /> Modifier</button>}</div>
              <div className="borrowed-details"><span><DoorOpen size={14} />{item.room}</span><span><Users size={14} />{item.borrower}</span><span><Clock3 size={14} />Depuis le {formatDate(item.borrowedAt)}</span></div>
            </div>
            {(canModerate || item.borrower === activeName) && <button className="button button-secondary" onClick={() => void returnItem(item)}><Check size={16} /> Marquer rangé</button>}
          </article>)}
            {visibleBorrowedItems.length === 0 && <div className="empty-state"><PackageCheck size={24} /><b>{isAdmin || isProfessor ? 'Tout le matériel est rangé' : 'Aucun emprunt à afficher'}</b><span>{isAdmin || isProfessor ? 'Les prochains emprunts apparaîtront ici.' : 'Vos emprunts en cours apparaîtront ici.'}</span></div>}
          </div>
        </section>}

        {activeTab === 'accounts' && <section className="panel accounts-panel"><div className="panel-header"><div><h2>Comptes utilisateurs</h2><p>{accounts.length} personnes · {pendingCount} en attente de vérification</p></div><div className="account-tools"><label className="filter-select account-role-filter"><select aria-label="Filtrer par rôle" value={accountRoleFilter} onChange={(event) => setAccountRoleFilter(event.target.value)}><option value="all">Tous les rôles</option>{roleOptions.map((option) => <option key={option} value={option}>{roleNames[option]}</option>)}</select><ChevronDown size={14} /></label><label className="search-box account-search"><Search size={16} /><input placeholder="Rechercher un compte…" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div></div><div className="accounts-table-wrap"><table className="accounts-table"><thead><tr><th>PERSONNE</th><th>RÔLE</th><th>INSCRIPTION</th><th>ACCÈS</th><th><span className="sr-only">Modifier</span></th></tr></thead><tbody>{accounts.filter((account) => (accountRoleFilter === 'all' || account.role === accountRoleFilter) && `${account.name} ${account.email}`.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))).map((account) => <tr key={account.id}><td><div className="account-person"><span className="account-avatar">{account.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><span><b>{account.name}</b><small>{account.email}</small></span></div></td><td><span className={`role-badge role-${account.role}`}>{roleNames[account.role]}</span></td><td className="date-cell">{formatDate(account.joinedAt)}</td><td><span className={`access-dot ${account.role === 'blocked' ? 'access-blocked' : account.role === 'pending' ? 'access-pending' : 'access-ok'}`} />{account.role === 'blocked' ? 'Bloqué' : account.role === 'pending' ? 'À vérifier' : 'Actif'}</td><td className="account-role-actions">{(isAdmin || isProfessor && account.role === 'pending') && <><select className="role-select" aria-label={`Rôle de ${account.name}`} value={account.role} onChange={(event) => void updateRole(account.id, event.target.value as Role)}>{(isAdmin ? roleOptions : ['pending', 'student']).map((option) => <option key={option} value={option}>{roleNames[option]}</option>)}</select>{account.role === 'pending' && <button className="button button-primary account-accept" onClick={() => void updateRole(account.id, 'student')}><Check size={14} /> Accepter</button>}</>}{isAdmin && !account.protectedAdmin && account.id !== session?.user.id && <button className="action-button action-delete account-delete-button" aria-label={`Supprimer le compte ${account.name}`} title="Supprimer ce compte" onClick={() => setModal({ type: 'delete-account', itemId: account.id })}><Trash2 size={15} /></button>}</td></tr>)}</tbody></table></div>
          {!isAdmin && !isProfessor && <p className="permission-note accounts-permission">La gestion des comptes est réservée aux professeurs et administrateurs.</p>}
        </section>}

        {activeTab === 'protection' && <div className="protection-layout"><section className="panel protection-panel"><div className="panel-header"><div><h2>Niveau de protection</h2><p>Les changements sont appliqués à l’ensemble de l’espace.</p></div><span className="protection-status"><Shield size={15} /> Niveau {settings.level}</span></div><div className="levels-list">{[
          { level: 0, title: 'Accès ouvert', desc: 'Fonctionnement normal. Les visiteurs peuvent consulter les informations publiques.' },
          { level: 1, title: 'Connexion obligatoire', desc: 'Les personnes invitées ne peuvent plus accéder sans se connecter.' },
          { level: 2, title: 'Comptes vérifiés uniquement', desc: 'La connexion est requise et les comptes en attente sont bloqués.' },
          { level: 3, title: 'Étudiants suspendus', desc: 'Les étudiants ne peuvent plus accéder au matériel.' },
          { level: 4, title: 'Administrateurs uniquement', desc: 'Tout le monde est déconnecté, sauf les administrateurs.' },
        ].map((level) => <button key={level.level} disabled={(!isAdmin && !isProfessor) || (!isAdmin && level.level > 3)} className={`level-option ${settings.level === level.level ? 'level-selected' : ''} ${level.level === 4 ? 'level-danger' : ''}`} onClick={() => void updateProtection({ level: level.level })}><span className="level-radio">{settings.level === level.level && <i />}</span><span className="level-copy"><b>{level.title}</b><small>{level.desc}</small></span><span className="level-number">0{level.level}</span></button>)}</div>{!canModerate && <p className="permission-note">La modification de la protection est réservée aux professeurs et administrateurs.</p>}</section>
          <aside className="panel settings-panel"><div className="panel-header"><div><h2>Paramètres du site</h2><p>Gestion complémentaire</p></div><Settings2 size={18} /></div><div className="settings-group"><p className="settings-heading">INSCRIPTIONS</p><label className="setting-row"><span><b>Autoriser les inscriptions</b><small>Les nouveaux utilisateurs peuvent créer un compte.</small></span><input type="checkbox" checked={settings.signupEnabled} disabled={!canModerate} onChange={(event) => void updateProtection({ signupEnabled: event.target.checked })} /></label><label className="setting-row"><span><b>Liste d’identifiants autorisés</b><small>Limiter les nouvelles inscriptions à cette liste.</small></span><input type="checkbox" checked={settings.allowlistEnabled} disabled={!canModerate} onChange={(event) => void updateProtection({ allowlistEnabled: event.target.checked })} /></label>{settings.allowlistEnabled && <textarea disabled={!canModerate} className="allowlist-input" value={settings.allowlist} onChange={(event) => setSettings((current) => ({ ...current, allowlist: event.target.value }))} onBlur={() => void updateProtection({ allowlist: settings.allowlist })} aria-label="Identifiants autorisés" />}</div><div className="settings-group"><p className="settings-heading">NETTOYAGE DES DONNÉES</p><button className="maintenance-action" disabled={!isAdmin} onClick={() => { setItems((current) => current.filter((item) => !item.returnedAt || Date.now() - new Date(item.returnedAt).getTime() < 90 * 86400000)); notify('Les entrées de plus de 90 jours ont été supprimées.') }}><span><b>Supprimer les logs de + de 90 jours</b><small>Conserve les entrées récentes.</small></span><Trash2 size={16} /></button><button className="maintenance-action" disabled={!isAdmin} onClick={() => { setItems([]); notify('Tous les logs ont été supprimés.') }}><span><b>Supprimer tous les logs</b><small>Action réservée aux administrateurs.</small></span><Trash2 size={16} /></button><button className="maintenance-action" disabled={!isAdmin} onClick={() => { setAccounts((current) => current.filter((account) => account.role !== 'pending')); notify('Les comptes non vérifiés ont été supprimés.') }}><span><b>Supprimer les comptes non vérifiés</b><small>Comptes en attente uniquement.</small></span><Trash2 size={16} /></button><button className="maintenance-action maintenance-danger" disabled={!isAdmin} onClick={() => { setAccounts([]); notify('Tous les comptes de la démo ont été supprimés.') }}><span><b>Supprimer tous les comptes</b><small>Cette action ne peut pas être annulée.</small></span><Trash2 size={16} /></button></div><div className="settings-group"><p className="settings-heading">INVENTAIRE</p><button className="maintenance-action" onClick={() => notify('La gestion des salles se configure dans la table rooms de Supabase.') }><span><b>Salles et noms d’équipement</b><small>Préremplir les champs d’ajout.</small></span><DoorOpen size={16} /></button></div></aside></div>}
        {activeTab === 'protection' && <CatalogManager isAdmin={isAdmin} rooms={knownRooms} equipmentNames={equipmentNames} onRoomsChange={setKnownRooms} onEquipmentNamesChange={setEquipmentNames} />}
      </div>
    </main>

    {modal?.type === 'report' && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="report-title"><button className="dialog-close" aria-label="Fermer" onClick={() => setModal(null)}><X size={18} /></button><span className="dialog-icon dialog-icon-alert"><CircleAlert size={20} /></span><p className="eyebrow">JOURNAL · SIGNALEMENT</p><h2 id="report-title">Signaler ce matériel</h2><p className="dialog-intro">Indiquez le problème constaté. Votre nom et la date seront enregistrés avec le signalement.</p><form onSubmit={submitReport}><label className="dialog-label">Raison du signalement<textarea autoFocus required rows={4} placeholder="Décrivez le problème…" value={reportReason} onChange={(event) => setReportReason(event.target.value)} /></label><div className="dialog-footer"><button type="button" className="button button-secondary" onClick={() => setModal(null)}>Annuler</button><button type="submit" className="button button-danger"><CircleAlert size={16} /> Enregistrer le signalement</button></div></form></section></div>}
    {modal?.type === 'delete' && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="delete-title"><button className="dialog-close" aria-label="Fermer" onClick={() => setModal(null)}><X size={18} /></button><span className="dialog-icon dialog-icon-alert"><Trash2 size={20} /></span><p className="eyebrow">ACTION IRRÉVERSIBLE</p><h2 id="delete-title">Supprimer cette entrée ?</h2><p className="dialog-intro">Le matériel et son historique seront retirés du journal.</p><div className="dialog-footer"><button className="button button-secondary" onClick={() => setModal(null)}>Annuler</button><button className="button button-danger" onClick={() => void deleteItem()}><Trash2 size={16} /> Supprimer</button></div></section></div>}
    {modal?.type === 'delete-account' && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="delete-account-title"><button className="dialog-close" aria-label="Fermer" onClick={() => setModal(null)}><X size={18} /></button><span className="dialog-icon dialog-icon-alert"><Trash2 size={20} /></span><p className="eyebrow">ACTION IRRÉVERSIBLE</p><h2 id="delete-account-title">Supprimer ce compte ?</h2><p className="dialog-intro">Le compte et son accès à l’application seront supprimés. Cette action est définitive.</p><div className="dialog-footer"><button className="button button-secondary" onClick={() => setModal(null)}>Annuler</button><button className="button button-danger" onClick={() => void deleteAccount(modal.itemId)}><Trash2 size={16} /> Supprimer le compte</button></div></section></div>}
    {modal?.type === 'edit' && editingItem && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="edit-title"><button className="dialog-close" aria-label="Fermer" onClick={() => setModal(null)}><X size={18} /></button><p className="eyebrow">MATÉRIEL EMPRUNTÉ</p><h2 id="edit-title">Modifier les informations</h2><p className="dialog-intro">Modifiez les détails du matériel. La date d’emprunt ne sera pas changée.</p><form onSubmit={saveItemEdits} className="edit-item-form"><label className="dialog-label">Nom du matériel<input className="identity-input" value={editName} onChange={(event) => setEditName(event.target.value)} /></label><label className="dialog-label">Salle de prise<input className="identity-input" value={editRoom} onChange={(event) => setEditRoom(event.target.value)} /></label><label className="dialog-label">Message d’ajout<textarea rows={3} value={editNote} onChange={(event) => setEditNote(event.target.value)} /></label><p className="borrow-date-note">Emprunt du {formatDate(editingItem.borrowedAt)}</p><div className="dialog-footer"><button type="button" className="button button-secondary" onClick={() => setModal(null)}>Annuler</button><button type="submit" className="button button-primary">Enregistrer</button></div></form></section></div>}
    {modal?.type === 'identity' && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="identity-title"><button className="dialog-close" aria-label="Fermer" onClick={() => setModal(null)}><X size={18} /></button><p className="eyebrow">ACTION INVITÉE</p><h2 id="identity-title">Quel est votre nom ?</h2><p className="dialog-intro">Votre nom sera associé à cette action dans le journal du matériel.</p><form onSubmit={submitGuestIdentity}><label className="dialog-label">Prénom et nom<input className="identity-input" required autoFocus value={identityName} onChange={(event) => setIdentityName(event.target.value)} autoComplete="name" /></label>{identityError && <p className="auth-error" role="alert">{identityError}</p>}<div className="dialog-footer"><button type="button" className="button button-secondary" onClick={() => setModal(null)}>Annuler</button><button type="submit" className="button button-primary">Continuer</button></div></form></section></div>}
    {authDialogOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthDialogOpen(false) }}><section className="dialog auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="dialog-close" aria-label="Fermer" onClick={() => setAuthDialogOpen(false)}><X size={18} /></button><BrandMark /><p className="eyebrow">ESPACE MATÉRIEL · UHA</p><h2 id="auth-title">{creatingAccount ? 'Créer un compte' : 'Connexion'}</h2><p className="dialog-intro">Connectez-vous ou créez un compte pour retrouver vos emprunts.</p><form onSubmit={signIn} className="auth-form">{creatingAccount && <label>Nom complet<input required value={authName} onChange={(event) => setAuthName(event.target.value)} autoComplete="name" /></label>}<label>Adresse e-mail<input required type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} autoComplete="email" /></label><label>Mot de passe<input required minLength={8} type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} autoComplete={creatingAccount ? 'new-password' : 'current-password'} /></label>{authError && <p className="auth-error" role="alert">{authError}</p>}<button className="button button-primary auth-submit" type="submit">{creatingAccount ? 'Créer mon compte' : 'Se connecter'} <ArrowDownUp size={16} /></button></form><button className="text-button auth-switch" onClick={() => { setCreatingAccount((current) => !current); setAuthError('') }}>{creatingAccount ? 'Déjà un compte ? Se connecter' : 'Première visite ? Créer un compte'}</button></section></div>}
    {bugDialogOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBugDialogOpen(false) }}><section className="dialog bug-dialog" role="dialog" aria-modal="true" aria-labelledby="bug-dialog-title"><button className="dialog-close" aria-label="Fermer" onClick={() => setBugDialogOpen(false)}><X size={18} /></button><span className="dialog-icon bug-dialog-icon"><Bug size={20} /></span><p className="eyebrow">AIDE</p><h2 id="bug-dialog-title">{isAdmin ? 'Signalements de bugs' : 'Signaler un bug'}</h2>{isAdmin ? <div className="bug-report-list">{bugReports.length ? bugReports.map((report) => <article className={`bug-report ${report.resolved_at ? 'bug-report-resolved' : ''}`} key={report.id}><div className="bug-report-heading"><b>{report.reporter_name}</b><time>{formatDate(report.created_at)}</time></div><p>{report.message}</p><button className="button button-secondary" onClick={() => void toggleBugReportResolved(report)}>{report.resolved_at ? 'Rouvrir' : 'Marquer traité'}</button></article>) : <p className="bug-empty">Aucun signalement pour le moment.</p>}</div> : <><p className="dialog-intro">Décris le problème rencontré. Seuls les administrateurs pourront lire le signalement.</p><form onSubmit={submitBugReport} className="bug-report-form"><label className="dialog-label">Description<textarea required minLength={8} maxLength={3000} rows={5} placeholder="Que s’est-il passé ? Quelles étapes permettent de reproduire le problème ?" value={bugMessage} onChange={(event) => setBugMessage(event.target.value)} /></label><small className="bug-character-count">{bugMessage.length}/3000</small><div className="dialog-footer"><button type="button" className="button button-secondary" onClick={() => setBugDialogOpen(false)}>Annuler</button><button type="submit" className="button button-primary" disabled={bugSubmitting}>{bugSubmitting ? 'Envoi…' : 'Envoyer le signalement'}</button></div></form></>}</section></div>}
    {aboutOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAboutOpen(false) }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="about-title"><button className="dialog-close" aria-label="Fermer" onClick={() => setAboutOpen(false)}><X size={18} /></button><span className="dialog-icon"><CircleHelp size={20} /></span><p className="eyebrow">À PROPOS</p><h2 id="about-title">UHAmateriel</h2><p className="dialog-intro">Projet expérimental, non officiel, de gestion et de suivi du matériel pédagogique.</p><p className="dialog-intro">Hébergé sur GitHub Pages et utilisant Supabase pour l’authentification et les données. Réalisé par un étudiant de GEII; ce projet n’est pas un service officiel de l’UHA.</p><a href="https://uhamateriel.github.io/uhamateriel/">uhamateriel.github.io/uhamateriel</a></section></div>}
    {toast && <div className="toast" role="status"><CheckCircle2 size={17} />{toast}<button aria-label="Fermer" onClick={() => setToast('')}><X size={15} /></button></div>}
  </div>
}

function BrandMark() {
  return <div className="brand-mark"><img className="brand-logo" src={uhaLogo} alt="Université de Haute-Alsace" /></div>
}

type CatalogManagerProps = {
  isAdmin: boolean
  rooms: string[]
  equipmentNames: string[]
  onRoomsChange: (rooms: string[]) => void
  onEquipmentNamesChange: (names: string[]) => void
}

function CatalogManager({ isAdmin, rooms, equipmentNames, onRoomsChange, onEquipmentNamesChange }: CatalogManagerProps) {
  const [roomName, setRoomName] = useState('')
  const [equipmentName, setEquipmentName] = useState('')
  const [message, setMessage] = useState('')

  const saveEntry = async (type: 'rooms' | 'equipment_names', value: string) => {
    const name = value.trim()
    if (!name) return
    const currentEntries = type === 'rooms' ? rooms : equipmentNames
    const updateEntries = type === 'rooms' ? onRoomsChange : onEquipmentNamesChange
    if (currentEntries.includes(name)) {
      setMessage('Cet élément existe déjà.')
      return
    }
    if (supabase) {
      const { error } = await supabase.from(type).insert({ name })
      if (error) {
        setMessage(`Enregistrement refusé : ${error.message}`)
        return
      }
    }
    updateEntries([...currentEntries, name].sort((a, b) => a.localeCompare(b, 'fr')))
    if (type === 'rooms') setRoomName('')
    else setEquipmentName('')
    setMessage('Élément ajouté au catalogue.')
  }

  const removeEntry = async (type: 'rooms' | 'equipment_names', name: string) => {
    const currentEntries = type === 'rooms' ? rooms : equipmentNames
    const updateEntries = type === 'rooms' ? onRoomsChange : onEquipmentNamesChange
    if (supabase) {
      const { error } = await supabase.from(type).delete().eq('name', name)
      if (error) {
        setMessage(`Suppression refusée : ${error.message}`)
        return
      }
    }
    updateEntries(currentEntries.filter((entry) => entry !== name))
    setMessage('Élément retiré du catalogue.')
  }

  const renderCatalog = (type: 'rooms' | 'equipment_names', entries: string[], label: string) => <div className="catalog-column">
    <h3>{label}</h3>
    <form className="catalog-form" onSubmit={(event) => { event.preventDefault(); void saveEntry(type, type === 'rooms' ? roomName : equipmentName) }}>
      <input aria-label={`Nom ${label.toLocaleLowerCase('fr')}`} placeholder={type === 'rooms' ? 'Ex. Bâtiment C · C214' : 'Ex. Microphone Rode NTG'} value={type === 'rooms' ? roomName : equipmentName} onChange={(event) => type === 'rooms' ? setRoomName(event.target.value) : setEquipmentName(event.target.value)} disabled={!isAdmin} />
      <button className="button button-primary" type="submit" disabled={!isAdmin}><Plus size={15} /> Ajouter</button>
    </form>
    <ul className="catalog-list">{entries.map((entry) => <li key={entry}><span>{entry}</span><button aria-label={`Supprimer ${entry}`} title="Supprimer" disabled={!isAdmin} onClick={() => void removeEntry(type, entry)}><Trash2 size={14} /></button></li>)}</ul>
  </div>

  return <section className="panel catalog-panel"><div className="panel-header"><div><h2>Salles et noms d’équipement</h2><p>Ces listes facilitent la saisie lors de l’ajout de matériel.</p></div><DoorOpen size={18} /></div><div className="catalog-columns">{renderCatalog('rooms', rooms, 'Salles')}{renderCatalog('equipment_names', equipmentNames, 'Noms de matériel')}</div>{message && <p className="catalog-message" role="status">{message}</p>}{!isAdmin && <p className="permission-note">Seuls les administrateurs peuvent modifier le catalogue.</p>}</section>
}

export default App
