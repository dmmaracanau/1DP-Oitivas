import { 
  collection, 
  collectionGroup,
  onSnapshot, 
  setDoc, 
  deleteDoc, 
  doc, 
  getDoc,
  getDocs,
  Unsubscribe
} from 'firebase/firestore';
import { 
  ref as rtdbRef, 
  set as rtdbSet, 
  update as rtdbUpdate, 
  remove as rtdbRemove, 
  get as rtdbGet,
  onValue as rtdbOnValue,
  Unsubscribe as RTDBUnsubscribe
} from 'firebase/database';
import { db, rtdb, auth, handleFirestoreError, OperationType, executeFirestoreWithRetry } from '../firebase';
import { Oitiva } from '../types/oitiva';
import { formatDateBR } from '../utils/formatters';

const ADMIN_ALL_CACHE_KEY = 'oitivas_admin_all_cache_v1';

// Sanitiza payload para evitar valores undefined no Firestore
function sanitizePayload<T extends Record<string, any>>(obj: T): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    if (obj[key] !== undefined) {
      result[key] = obj[key];
    }
  }
  return result;
}

export const DEFAULT_SHARED_GUEST_UID = 'cartorio_geral_maracanau';

// Helpers de cache local e segurança de dados isolados por UID do usuário
function getLocalCache(uid: string): Oitiva[] {
  try {
    const raw = localStorage.getItem(`oitivas_user_${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
    // Fallback: se cache do UID estiver vazio, tenta resgatar o backup de segurança do usuário
    const backupRaw = localStorage.getItem(`oitivas_backup_${uid}`);
    if (backupRaw) {
      const backupParsed = JSON.parse(backupRaw);
      if (Array.isArray(backupParsed) && backupParsed.length > 0) {
        return backupParsed;
      }
    }
    return [];
  } catch {
    return [];
  }
}

function setLocalCache(uid: string, data: Oitiva[]) {
  try {
    localStorage.setItem(`oitivas_user_${uid}`, JSON.stringify(data));
    // Mantém backup de segurança persistente se houver registros
    if (data.length > 0) {
      localStorage.setItem(`oitivas_backup_${uid}`, JSON.stringify(data));
    }
  } catch (err) {
    console.warn("Falha ao salvar cache local isolado:", err);
  }
}

// Resgata o UID ativo com múltiplas camadas de fallback resilientes
export function resolveActiveUid(explicitUid?: string, dataUid?: string): string {
  if (explicitUid && explicitUid.trim() && 
      explicitUid !== 'guest_default' && 
      explicitUid !== 'guest_user' && 
      explicitUid !== 'cartorio_maracanau' &&
      explicitUid !== DEFAULT_SHARED_GUEST_UID) {
    return explicitUid.trim();
  }
  if (dataUid && dataUid.trim() && 
      dataUid !== 'guest_default' && 
      dataUid !== 'guest_user' && 
      dataUid !== 'cartorio_maracanau' &&
      dataUid !== DEFAULT_SHARED_GUEST_UID) {
    return dataUid.trim();
  }
  if (auth.currentUser?.uid && !auth.currentUser.isAnonymous) {
    return auth.currentUser.uid;
  }
  // Tenta recuperar da sessão salva em localStorage
  try {
    const sessionRaw = localStorage.getItem('oitivas_user_session');
    if (sessionRaw) {
      const parsed = JSON.parse(sessionRaw);
      if (parsed?.uid && 
          parsed.uid !== 'guest_default' && 
          parsed.uid !== 'guest_user' && 
          parsed.uid !== 'cartorio_maracanau') {
        return parsed.uid;
      }
    }
  } catch {}
  return DEFAULT_SHARED_GUEST_UID;
}

function getAdminLocalCache(): Oitiva[] {
  try {
    const raw = localStorage.getItem(ADMIN_ALL_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function setAdminLocalCache(data: Oitiva[]) {
  try {
    localStorage.setItem(ADMIN_ALL_CACHE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn("Falha ao salvar cache administrativo:", err);
  }
}

function upsertAdminLocalCache(itemPatch: Partial<Oitiva> & { id: string }) {
  try {
    const current = getAdminLocalCache();
    if (current.length === 0) return;
    const exists = current.some(x => x.id === itemPatch.id);
    const updated = exists
      ? current.map(x => (x.id === itemPatch.id ? { ...x, ...itemPatch } : x))
      : [{ ...(itemPatch as Oitiva) }, ...current];
    setAdminLocalCache(sortOitivas(updated));
  } catch {}
}

function removeFromAdminLocalCache(id: string) {
  try {
    const current = getAdminLocalCache();
    if (current.length === 0) return;
    setAdminLocalCache(current.filter(x => x.id !== id));
  } catch {}
}

function getCurrentOperatorName(): string {
  try {
    const sessionRaw = localStorage.getItem('oitivas_user_session');
    if (sessionRaw) {
      const parsed = JSON.parse(sessionRaw);
      if (parsed?.displayName && parsed.displayName.trim()) {
        return parsed.displayName.trim();
      }
      if (parsed?.email && parsed.email.trim()) {
        return parsed.email.trim();
      }
    }
  } catch {}
  if (auth.currentUser?.displayName) return auth.currentUser.displayName;
  if (auth.currentUser?.email) return auth.currentUser.email;
  return 'Servidor Policial';
}

// Resolve o UID proprietário exato para mutações (preserva o UID original do dono mesmo para contas guest ou outros usuários editados por admin)
function resolveTargetUidForMutation(explicitOwnerUid?: string, dataUid?: string): string {
  if (explicitOwnerUid && explicitOwnerUid.trim()) {
    return explicitOwnerUid.trim();
  }
  if (dataUid && dataUid.trim()) {
    return dataUid.trim();
  }
  return resolveActiveUid();
}

interface UserDirectoryEntry {
  displayName?: string;
  email?: string;
  username?: string;
}

function resolveCreatorFullNameFromDirectory(
  oitiva: Oitiva,
  usersMap: Map<string, UserDirectoryEntry>
): string {
  const lookupUids = [oitiva.createdByUid, oitiva.uid].filter((v): v is string => Boolean(v && v.trim()));
  let directoryName = '';
  let directoryEmail = '';

  for (const uid of lookupUids) {
    const entry = usersMap.get(uid);
    if (entry) {
      if (!directoryName && entry.displayName && entry.displayName.trim()) {
        const clean = entry.displayName.trim();
        if (clean.toLowerCase() !== 'servidor' && clean.toLowerCase() !== 'cartório de oitivas') {
          directoryName = clean;
        }
      }
      if (!directoryEmail && entry.email) {
        directoryEmail = entry.email;
      }
    }
  }

  const storedCreator = (oitiva.createdBy || '').trim();
  const storedLower = storedCreator.toLowerCase();
  const isGenericOrEmail =
    !storedCreator ||
    storedLower === 'cartório de oitivas' ||
    storedLower === 'cartorio de oitivas' ||
    storedLower === 'servidor' ||
    storedLower === 'servidor policial' ||
    storedCreator.includes('@');

  if (directoryName) {
    return directoryName;
  }
  if (storedCreator && !isGenericOrEmail) {
    return storedCreator;
  }
  if (storedCreator) {
    return storedCreator;
  }
  if (directoryEmail) {
    return directoryEmail;
  }
  if (oitiva.clerkName && oitiva.clerkName.trim()) {
    return oitiva.clerkName.trim();
  }
  return 'Servidor Policial';
}

function mapRawToOitiva(id: string, d: any, ownerUid: string): Oitiva {
  return {
    id,
    uid: ownerUid,
    personName: d.personName || 'Sem nome',
    date: d.date || '',
    time: d.time || '',
    procedureNumber: d.procedureNumber || '',
    procedureType: d.procedureType || '',
    role: d.role || 'Testemunha',
    cpf: d.cpf || '',
    rg: d.rg || '',
    phone: d.phone || '',
    email: d.email || '',
    address: d.address || '',
    neighborhood: d.neighborhood || '',
    city: d.city || '',
    officerName: d.officerName || '',
    clerkName: d.clerkName || '',
    modality: d.modality || 'Presencial',
    locationOrLink: d.locationOrLink || '',
    status: d.status || 'Agendada',
    notes: d.notes || '',
    intimationSent: Boolean(d.intimationSent),
    intimationNumber: d.intimationNumber || '',
    attemptNumber: typeof d.attemptNumber === 'number' && Number.isFinite(d.attemptNumber) && d.attemptNumber >= 1
      ? Math.floor(d.attemptNumber)
      : undefined,
    intimationAdditionalInfo: d.intimationAdditionalInfo || '',
    history: Array.isArray(d.history) ? d.history : [],
    googleCalendarEventId: d.googleCalendarEventId || '',
    googleDriveDocId: d.googleDriveDocId || '',
    googleDriveDocUrl: d.googleDriveDocUrl || '',
    lastGmailSentAt: d.lastGmailSentAt || undefined,
    createdAt: typeof d.createdAt === 'number' ? d.createdAt : Date.now(),
    updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : Date.now(),
    createdBy: d.createdBy || '',
    createdByUid: d.createdByUid || ownerUid
  };
}

async function findOitivaRecord(id: string, targetUid: string): Promise<Oitiva | undefined> {
  const userCached = getLocalCache(targetUid).find(x => x.id === id);
  if (userCached) return userCached;

  const adminCached = getAdminLocalCache().find(x => x.id === id);
  if (adminCached) return adminCached;

  try {
    const docSnap = await getDoc(doc(db, 'users', targetUid, 'oitivas', id));
    if (docSnap.exists()) {
      return mapRawToOitiva(docSnap.id, docSnap.data(), targetUid);
    }
  } catch {}

  try {
    if (rtdb) {
      const snap = await rtdbGet(rtdbRef(rtdb, `users/${targetUid}/oitivas/${id}`));
      if (snap.exists()) {
        return mapRawToOitiva(id, snap.val(), targetUid);
      }
    }
  } catch {}

  return undefined;
}

function sortOitivas(items: Oitiva[]): Oitiva[] {
  return items.sort((a, b) => {
    const dateComp = (a.date || '').localeCompare(b.date || '');
    if (dateComp !== 0) return dateComp;
    return (a.time || '00:00').localeCompare(b.time || '00:00');
  });
}

export const oitivaService = {
  /**
   * Assinatura em tempo real estritamente isolada por usuário (UID).
   * O calendário do Usuário A é 100% independente do Usuário B.
   */
  subscribe(
    uid: string,
    onData: (oitivas: Oitiva[]) => void,
    onError?: (err: Error) => void,
    onStatusChange?: (status: 'connected' | 'syncing' | 'offline') => void
  ): () => void {
    const targetUid = resolveActiveUid(uid);

    if (onStatusChange) onStatusChange('syncing');

    // 1. Carrega cache local instantaneamente para este usuário específico
    const cached = getLocalCache(targetUid);
    if (cached.length > 0) {
      onData(sortOitivas(cached));
    } else {
      onData([]);
    }

    let unsubFirestore: Unsubscribe | null = null;
    let unsubRTDB: RTDBUnsubscribe | null = null;

    // 2. Listener do Firestore isolado na subcoleção do usuário: /users/{uid}/oitivas
    try {
      const userOitivasCol = collection(db, 'users', targetUid, 'oitivas');
      unsubFirestore = onSnapshot(
        userOitivasCol,
        (snapshot) => {
          if (onStatusChange) onStatusChange('connected');
          const itemsMap = new Map<string, Oitiva>();

          snapshot.forEach((docSnap) => {
            itemsMap.set(docSnap.id, mapRawToOitiva(docSnap.id, docSnap.data(), targetUid));
          });

          // Proteção anti-perda: se o snapshot do Firestore vier vazio (por exemplo, durante oscilação transitória de conexão),
          // mas nós temos cache local ou backup com dados válidos, preservamos os dados em cache e sincronizamos
          if (itemsMap.size === 0) {
            const existingCache = getLocalCache(targetUid);
            if (existingCache.length > 0) {
              console.warn(`[AntiDataLoss] Snapshot vazio recebido para UID ${targetUid}, mas cache local contém ${existingCache.length} oitivas. Preservando e garantindo integridade.`);
              onData(sortOitivas(existingCache));
              
              // Se a resposta veio do servidor (não apenas cache) e está vazia, pode ser que o usuário acabou de trocar de dispositivo
              // ou houve uma oscilação na nuvem: re-sincroniza preventivamente o cache local para o Firestore
              if (!snapshot.metadata.fromCache) {
                existingCache.forEach(cachedItem => {
                  const docRef = doc(db, 'users', targetUid, 'oitivas', cachedItem.id);
                  setDoc(docRef, sanitizePayload(cachedItem), { merge: true }).catch(() => {});
                });
              }
              return;
            }
          }

          // Merge inteligente com cache local: caso haja alguma oitiva recente salva localmente que ainda não foi baixada pelo snapshot
          const existingCache = getLocalCache(targetUid);
          if (existingCache.length > 0) {
            existingCache.forEach(cachedItem => {
              if (!itemsMap.has(cachedItem.id)) {
                // Se foi atualizada nos últimos 7 dias, preserva para não perder alterações não enviadas
                const ageMs = Date.now() - (cachedItem.updatedAt || 0);
                if (ageMs < 7 * 24 * 60 * 60 * 1000) {
                  itemsMap.set(cachedItem.id, cachedItem);
                  const docRef = doc(db, 'users', targetUid, 'oitivas', cachedItem.id);
                  setDoc(docRef, sanitizePayload(cachedItem), { merge: true }).catch(() => {});
                }
              }
            });
          }

          const sortedList = sortOitivas(Array.from(itemsMap.values()));
          setLocalCache(targetUid, sortedList);
          onData(sortedList);
        },
        (firestoreErr) => {
          console.warn("Firestore snapshot notice:", firestoreErr);
          if (onStatusChange) onStatusChange('offline');
          const cachedItems = getLocalCache(targetUid);
          if (cachedItems.length > 0) {
            onData(sortOitivas(cachedItems));
          }
          handleFirestoreError(firestoreErr, OperationType.LIST, `users/${targetUid}/oitivas`);
          if (onError) onError(firestoreErr);
        }
      );
    } catch (err: any) {
      console.warn("Erro ao iniciar listener do Firestore:", err);
      if (onStatusChange) onStatusChange('offline');
      const cachedItems = getLocalCache(targetUid);
      if (cachedItems.length > 0) {
        onData(sortOitivas(cachedItems));
      }
      handleFirestoreError(err, OperationType.LIST, `users/${targetUid}/oitivas`);
      if (onError) onError(err);
    }

    // 3. Listener do Realtime Database isolado para este usuário: /users/{uid}/oitivas
    try {
      if (rtdb) {
        const userRTDBRef = rtdbRef(rtdb, `users/${targetUid}/oitivas`);
        unsubRTDB = rtdbOnValue(userRTDBRef, (snapshot) => {
          if (snapshot.exists()) {
            const val = snapshot.val();
            const rtdbItems: Oitiva[] = [];
            
            if (typeof val === 'object' && val !== null) {
              for (const [id, item] of Object.entries(val)) {
                if (item && typeof item === 'object') {
                  rtdbItems.push({
                    ...(item as any),
                    id,
                    uid: targetUid
                  });
                }
              }
            }

            if (rtdbItems.length > 0) {
              if (onStatusChange) onStatusChange('connected');
              const sorted = sortOitivas(rtdbItems);
              setLocalCache(targetUid, sorted);
              onData(sorted);
            }
          }
        }, (rtdbErr) => {
          console.warn("RTDB listener notice:", rtdbErr);
        });
      }
    } catch (rtdbErr) {
      console.warn("Aviso no listener RTDB:", rtdbErr);
    }

    return () => {
      if (unsubFirestore) unsubFirestore();
      if (unsubRTDB) unsubRTDB();
    };
  },

  /**
   * Assinatura em tempo real GLOBAL (exclusiva para usuários Administradores).
   * Carrega e agrega TODAS as oitivas de TODOS os usuários do sistema (Firestore + RTDB),
   * enriquecendo cada registro com o nome completo do Policial criador a partir do diretório de usuários.
   */
  subscribeAllUsers(
    onData: (oitivas: Oitiva[]) => void,
    onError?: (err: Error) => void,
    onStatusChange?: (status: 'connected' | 'syncing' | 'offline') => void
  ): () => void {
    if (onStatusChange) onStatusChange('syncing');

    const cached = getAdminLocalCache();
    if (cached.length > 0) {
      onData(sortOitivas([...cached]));
    } else {
      onData([]);
    }

    const usersDirectory = new Map<string, UserDirectoryEntry>();
    const firestoreOitivasMap = new Map<string, Oitiva>();
    const rtdbOitivasMap = new Map<string, Oitiva>();
    let hasFirestoreOitivasLoaded = false;

    const emitMerged = () => {
      const mergedMap = new Map<string, Oitiva>();

      // 1. Base do Firestore (fonte primária quando carregada)
      firestoreOitivasMap.forEach((item, key) => {
        mergedMap.set(key, item);
      });

      // 2. Complemento do RTDB (inclui registros mais novos ou legados apenas no RTDB)
      rtdbOitivasMap.forEach((rtdbItem, key) => {
        const existing = mergedMap.get(key);
        if (!existing) {
          if (!hasFirestoreOitivasLoaded || rtdbItem) {
            mergedMap.set(key, rtdbItem);
          }
        } else if ((rtdbItem.updatedAt || 0) > (existing.updatedAt || 0)) {
          mergedMap.set(key, { ...existing, ...rtdbItem });
        }
      });

      const enriched = Array.from(mergedMap.values()).map((item) => ({
        ...item,
        createdBy: resolveCreatorFullNameFromDirectory(item, usersDirectory)
      }));

      const sorted = sortOitivas(enriched);
      if (sorted.length > 0 || hasFirestoreOitivasLoaded) {
        setAdminLocalCache(sorted);
        onData(sorted);
      }
    };

    let unsubUsersFirestore: Unsubscribe | null = null;
    let unsubOitivasGroup: Unsubscribe | null = null;
    let unsubRTDBUsers: RTDBUnsubscribe | null = null;

    // 1. Diretório de Usuários no Firestore (/users) para resolver o nome completo do Policial criador
    try {
      unsubUsersFirestore = onSnapshot(
        collection(db, 'users'),
        (snap) => {
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            usersDirectory.set(docSnap.id, {
              displayName: d.displayName || '',
              email: d.email || '',
              username: d.username || ''
            });
          });
          emitMerged();
        },
        (err) => {
          console.warn('Aviso ao ler diretório de usuários no Firestore:', err);
        }
      );
    } catch (err) {
      console.warn('Erro ao assinar diretório de usuários:', err);
    }

    // 2. CollectionGroup de todas as subcoleções 'oitivas' (todos os usuários + eventual coleção raiz)
    try {
      unsubOitivasGroup = onSnapshot(
        collectionGroup(db, 'oitivas'),
        (snapshot) => {
          if (onStatusChange) onStatusChange('connected');
          hasFirestoreOitivasLoaded = true;
          firestoreOitivasMap.clear();

          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            const parentCollection = docSnap.ref.parent;
            const ownerFromPath = parentCollection?.parent?.id;
            const ownerUid = (ownerFromPath && ownerFromPath.trim()) || (d.uid && String(d.uid).trim()) || DEFAULT_SHARED_GUEST_UID;
            const key = `${ownerUid}__${docSnap.id}`;
            firestoreOitivasMap.set(key, mapRawToOitiva(docSnap.id, d, ownerUid));
          });

          emitMerged();
        },
        (firestoreErr) => {
          console.warn('Firestore collectionGroup(oitivas) notice:', firestoreErr);
          if (onStatusChange) onStatusChange('offline');
          const cachedItems = getAdminLocalCache();
          if (cachedItems.length > 0) {
            onData(sortOitivas([...cachedItems]));
          }
          handleFirestoreError(firestoreErr, OperationType.LIST, 'collectionGroup/oitivas');
          if (onError) onError(firestoreErr);
        }
      );
    } catch (err: any) {
      console.warn('Erro ao iniciar listener global collectionGroup(oitivas):', err);
      if (onStatusChange) onStatusChange('offline');
      if (onError) onError(err);
    }

    // 3. Listener RTDB global em /users (extrai nomes de usuários + oitivas de cada usuário)
    try {
      if (rtdb) {
        const allUsersRtdbRef = rtdbRef(rtdb, 'users');
        unsubRTDBUsers = rtdbOnValue(
          allUsersRtdbRef,
          (snapshot) => {
            rtdbOitivasMap.clear();
            if (snapshot.exists()) {
              const allUsersVal = snapshot.val();
              if (allUsersVal && typeof allUsersVal === 'object') {
                for (const [ownerUid, userNode] of Object.entries(allUsersVal)) {
                  if (!userNode || typeof userNode !== 'object') continue;
                  const uData = userNode as any;

                  // Preserva/completa diretório de nomes a partir do RTDB caso ainda não esteja no Firestore
                  const existingEntry = usersDirectory.get(ownerUid);
                  if (!existingEntry || !existingEntry.displayName) {
                    usersDirectory.set(ownerUid, {
                      displayName: uData.displayName || existingEntry?.displayName || '',
                      email: uData.email || existingEntry?.email || '',
                      username: uData.username || existingEntry?.username || ''
                    });
                  }

                  if (uData.oitivas && typeof uData.oitivas === 'object') {
                    for (const [oitivaId, rawOitiva] of Object.entries(uData.oitivas)) {
                      if (rawOitiva && typeof rawOitiva === 'object') {
                        const key = `${ownerUid}__${oitivaId}`;
                        rtdbOitivasMap.set(key, mapRawToOitiva(oitivaId, rawOitiva, ownerUid));
                      }
                    }
                  }
                }
              }
            }
            if (rtdbOitivasMap.size > 0 && onStatusChange) {
              onStatusChange('connected');
            }
            emitMerged();
          },
          (rtdbErr) => {
            console.warn('RTDB admin global listener notice:', rtdbErr);
          }
        );
      }
    } catch (rtdbErr) {
      console.warn('Aviso no listener RTDB global:', rtdbErr);
    }

    return () => {
      if (unsubUsersFirestore) unsubUsersFirestore();
      if (unsubOitivasGroup) unsubOitivasGroup();
      if (unsubRTDBUsers) unsubRTDBUsers();
    };
  },

  /**
   * Migra oitivas salvas no modo não-autenticado/convidado para a conta do usuário
   * Garante que entradas feitas antes de efetuar login em um dispositivo nunca sejam perdidas
   */
  async migrateGuestOitivasToUser(targetUserUid: string): Promise<number> {
    if (!targetUserUid || targetUserUid === DEFAULT_SHARED_GUEST_UID) return 0;
    let migratedCount = 0;

    const guestUidsToCheck = [
      DEFAULT_SHARED_GUEST_UID,
      'guest_user',
      'guest_default',
      'cartorio_maracanau'
    ];

    for (const gUid of guestUidsToCheck) {
      try {
        // 1. Verifica cache local
        const localGuest = getLocalCache(gUid);
        if (localGuest.length > 0) {
          for (const item of localGuest) {
            await this.update(item.id, { ...item, uid: targetUserUid }, targetUserUid);
            migratedCount++;
          }
          localStorage.removeItem(`oitivas_user_${gUid}`);
          localStorage.removeItem(`oitivas_backup_${gUid}`);
        }

        // 2. Verifica Firestore
        const guestDocs = await getDocs(collection(db, 'users', gUid, 'oitivas'));
        for (const gDoc of guestDocs.docs) {
          const data = gDoc.data() as Oitiva;
          await this.update(gDoc.id, { ...data, uid: targetUserUid }, targetUserUid);
          await deleteDoc(doc(db, 'users', gUid, 'oitivas', gDoc.id)).catch(() => {});
          migratedCount++;
        }
      } catch (err) {
        console.warn(`[AntiDataLoss] Aviso ao migrar dados de ${gUid}:`, err);
      }
    }

    if (migratedCount > 0) {
      console.log(`[AntiDataLoss] ${migratedCount} oitiva(s) de sessão anterior migradas para a conta ${targetUserUid}.`);
    }
    return migratedCount;
  },

  /**
   * Cria nova oitiva estritamente isolada no ambiente do usuário
   */
  async create(data: Omit<Oitiva, 'id' | 'createdAt' | 'updatedAt'>, currentUid?: string): Promise<string> {
    const targetUid = resolveActiveUid(currentUid, data.uid);
    const now = Date.now();
    
    // Gera ID único no subdiretório do usuário
    const newDocRef = doc(collection(db, 'users', targetUid, 'oitivas'));
    const newId = newDocRef.id;

    const payload: Oitiva = {
      ...data,
      id: newId,
      uid: targetUid,
      personName: (data.personName || '').trim(),
      date: data.date || new Date().toISOString().split('T')[0],
      time: data.time || '10:00',
      status: data.status || 'Agendada',
      intimationSent: Boolean(data.intimationSent),
      createdAt: now,
      updatedAt: now
    };

    const sanitized = sanitizePayload(payload);

    // 1. Atualização no cache local deste usuário e cache admin
    const current = getLocalCache(targetUid);
    const newItems = sortOitivas([payload, ...current.filter(x => x.id !== newId)]);
    setLocalCache(targetUid, newItems);
    upsertAdminLocalCache(payload);

    // 2. Gravação no Firestore em /users/{uid}/oitivas/{id} com retry robusto
    try {
      await executeFirestoreWithRetry(
        () => setDoc(newDocRef, sanitized),
        { operationName: `createOitiva:${newId}` }
      );
    } catch (err: any) {
      console.warn("Erro ao salvar oitiva no Firestore:", err);
      handleFirestoreError(err, OperationType.CREATE, `users/${targetUid}/oitivas/${newId}`);
    }

    // 3. Gravação no Realtime Database em /users/{uid}/oitivas/{id}
    try {
      if (rtdb) {
        const itemRef = rtdbRef(rtdb, `users/${targetUid}/oitivas/${newId}`);
        await rtdbSet(itemRef, sanitized);
      }
    } catch (rtdbErr) {
      console.warn("Erro ao salvar oitiva no RTDB:", rtdbErr);
    }

    return newId;
  },

  /**
   * Atualiza oitiva no caminho do proprietário (UID) correspondente
   */
  async update(id: string, data: Partial<Omit<Oitiva, 'id'>>, currentUid?: string): Promise<void> {
    const targetUid = resolveTargetUidForMutation(currentUid, data.uid);
    const updatePayload = sanitizePayload({
      ...data,
      uid: targetUid,
      updatedAt: Date.now()
    });

    // 1. Atualização no cache local do usuário e verificação preventiva
    const current = getLocalCache(targetUid);
    const targetExists = current.some(item => item.id === id);

    let updated: Oitiva[];
    if (targetExists) {
      updated = current.map(item => item.id === id ? { ...item, ...updatePayload } : item);
    } else {
      updated = [...current, { id, uid: targetUid, ...updatePayload } as Oitiva];
    }
    setLocalCache(targetUid, sortOitivas(updated));
    upsertAdminLocalCache({ id, uid: targetUid, ...updatePayload });

    // 2. Gravação no Firestore com retry robusto
    try {
      const docRef = doc(db, 'users', targetUid, 'oitivas', id);
      await executeFirestoreWithRetry(
        () => setDoc(docRef, updatePayload, { merge: true }),
        { operationName: `updateOitiva:${id}` }
      );
    } catch (err: any) {
      console.warn("Erro ao atualizar oitiva no Firestore:", err);
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}/oitivas/${id}`);
    }

    // 3. Gravação no Realtime Database
    try {
      if (rtdb) {
        const itemRef = rtdbRef(rtdb, `users/${targetUid}/oitivas/${id}`);
        await rtdbUpdate(itemRef, updatePayload);
      }
    } catch (rtdbErr) {
      console.warn("Erro ao atualizar oitiva no RTDB:", rtdbErr);
    }
  },

  /**
   * Remarca uma oitiva para uma nova data/hora e registra histórico completo
   */
  async reschedule(
    id: string,
    newDate: string,
    newTime: string,
    reason?: string,
    currentUid?: string
  ): Promise<void> {
    const targetUid = resolveTargetUidForMutation(currentUid);
    const item = await findOitivaRecord(id, targetUid);

    const prevDate = item?.date || '';
    const prevTime = item?.time || '';

    const historyEntry = {
      id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      action: 'remarcada' as const,
      previousDate: prevDate,
      newDate: newDate,
      previousTime: prevTime,
      newTime: newTime,
      reason: reason || 'Remarcação solicitada',
      performedBy: getCurrentOperatorName()
    };

    const existingHistory = Array.isArray(item?.history) ? item.history : [];
    const newHistory = [...existingHistory, historyEntry];

    const nextAttemptNumber =
      typeof item?.attemptNumber === 'number' && Number.isFinite(item.attemptNumber) && item.attemptNumber >= 1
        ? Math.floor(item.attemptNumber) + 1
        : undefined;

    await this.update(
      id,
      {
        date: newDate,
        time: newTime,
        status: 'Remarcada',
        history: newHistory,
        ...(nextAttemptNumber !== undefined ? { attemptNumber: nextAttemptNumber } : {})
      },
      targetUid
    );
  },

  /**
   * Atualiza a data da oitiva (via Drag & Drop no calendário) e salva no histórico
   */
  async updateDate(
    id: string,
    newDate: string,
    currentUid?: string,
    newTime?: string
  ): Promise<void> {
    const targetUid = resolveTargetUidForMutation(currentUid);
    const item = await findOitivaRecord(id, targetUid);

    if (!item || item.date === newDate) {
      return;
    }

    const prevDate = item.date || '';
    const prevTime = item.time || '';
    const updatedTime = newTime || prevTime;

    const historyEntry = {
      id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      action: 'data_alterada' as const,
      previousDate: prevDate,
      newDate: newDate,
      previousTime: prevTime,
      newTime: updatedTime,
      reason: 'Movida no calendário (Drag and Drop)',
      performedBy: getCurrentOperatorName()
    };

    const existingHistory = Array.isArray(item.history) ? item.history : [];
    const newHistory = [...existingHistory, historyEntry];

    await this.update(
      id,
      {
        date: newDate,
        time: updatedTime,
        history: newHistory
      },
      targetUid
    );
  },

  /**
   * Resgata todo o histórico de oitivas e intimações de uma mesma pessoa (por CPF ou Nome)
   */
  getPersonHistory(personName: string, cpf?: string, allOitivas?: Oitiva[]): {
    matchedOitivas: Oitiva[];
    timeline: Array<{
      id: string;
      oitivaId: string;
      timestamp: number;
      dateStr: string;
      timeStr?: string;
      action: string;
      status: string;
      details: string;
      procedureNumber?: string;
      isCurrent?: boolean;
    }>;
  } {
    const cleanName = (personName || '').trim().toLowerCase();
    const cleanCpf = (cpf || '').replace(/\D/g, '');

    if (!cleanName && !cleanCpf) {
      return { matchedOitivas: [], timeline: [] };
    }

    const list = allOitivas && allOitivas.length > 0 
      ? allOitivas 
      : getLocalCache(resolveActiveUid());

    // Localiza todas as oitivas vinculadas à pessoa
    const matched = list.filter(o => {
      if (cleanCpf && o.cpf) {
        const itemCpf = o.cpf.replace(/\D/g, '');
        if (itemCpf && itemCpf === cleanCpf) return true;
      }
      if (cleanName && o.personName) {
        return o.personName.trim().toLowerCase() === cleanName;
      }
      return false;
    });

    const timeline: Array<{
      id: string;
      oitivaId: string;
      timestamp: number;
      dateStr: string;
      timeStr?: string;
      action: string;
      status: string;
      details: string;
      procedureNumber?: string;
      isCurrent?: boolean;
    }> = [];

    matched.forEach(o => {
      // 1. Evento de criação
      timeline.push({
        id: `created_${o.id}`,
        oitivaId: o.id,
        timestamp: o.createdAt || 0,
        dateStr: o.date,
        timeStr: o.time,
        action: 'Agendamento Inicial',
        status: o.status,
        details: `Oitiva agendada para ${o.date} às ${o.time || '10:00'} (${o.modality || 'Presencial'})`,
        procedureNumber: o.procedureNumber,
        isCurrent: true
      });

      // 2. Eventos gravados no histórico
      if (Array.isArray(o.history)) {
        o.history.forEach(h => {
          let actionLabel = 'Alteração';
          if (h.action === 'remarcada') actionLabel = 'Oitiva Remarcada';
          else if (h.action === 'data_alterada') actionLabel = 'Data Reagendada';
          else if (h.action === 'intimacao_enviada') actionLabel = 'Intimação Notificada';

          timeline.push({
            id: h.id,
            oitivaId: o.id,
            timestamp: h.timestamp,
            dateStr: h.newDate || h.previousDate || o.date,
            timeStr: h.newTime || h.previousTime || o.time,
            action: actionLabel,
            status: o.status,
            details: h.reason 
              ? `${h.reason} (De ${h.previousDate || 'data anterior'} para ${h.newDate || o.date})`
              : `Alterada de ${h.previousDate || 'data anterior'} para ${h.newDate || o.date}`,
            procedureNumber: o.procedureNumber,
            isCurrent: false
          });
        });
      }
    });

    // Ordena do mais recente para o mais antigo
    timeline.sort((a, b) => b.timestamp - a.timestamp);

    return {
      matchedOitivas: matched,
      timeline
    };
  },

  /**
   * Resgata a linha do tempo isolada e exclusiva de uma única oitiva (apenas os eventos desta oitiva).
   * Previne misturar históricos de outras oitivas mesmo que sejam da mesma pessoa ou procedimento.
   */
  getOitivaTimeline(oitiva: Oitiva): Array<{
    id: string;
    timestamp: number;
    dateStr: string;
    timeStr?: string;
    action: string;
    details: string;
    procedureNumber?: string;
    isInitial?: boolean;
  }> {
    if (!oitiva) return [];

    const timeline: Array<{
      id: string;
      timestamp: number;
      dateStr: string;
      timeStr?: string;
      action: string;
      details: string;
      procedureNumber?: string;
      isInitial?: boolean;
    }> = [];

    // 1. Eventos registrados estritamente nesta oitiva
    if (Array.isArray(oitiva.history)) {
      oitiva.history.forEach(h => {
        let actionLabel = 'Alteração';
        if (h.action === 'remarcada') actionLabel = 'Oitiva Remarcada';
        else if (h.action === 'data_alterada') actionLabel = 'Data Reagendada';
        else if (h.action === 'intimacao_enviada') actionLabel = 'Intimação Notificada';
        else if (h.action === 'status_alterado') actionLabel = 'Status Alterado';
        else if (h.action === 'restaurada') actionLabel = 'Restaurada';

        const prevDateFormatted = h.previousDate ? formatDateBR(h.previousDate) : 'data anterior';
        const newDateFormatted = h.newDate ? formatDateBR(h.newDate) : formatDateBR(oitiva.date);

        timeline.push({
          id: h.id,
          timestamp: h.timestamp || 0,
          dateStr: h.newDate || h.previousDate || oitiva.date,
          timeStr: h.newTime || h.previousTime || oitiva.time,
          action: actionLabel,
          details: h.reason 
            ? `${h.reason} (De ${prevDateFormatted} para ${newDateFormatted})`
            : `Alterada de ${prevDateFormatted} para ${newDateFormatted}`,
          procedureNumber: oitiva.procedureNumber,
          isInitial: false
        });
      });
    }

    // 2. Registro do agendamento original desta oitiva
    timeline.push({
      id: `initial_${oitiva.id}`,
      timestamp: oitiva.createdAt || 0,
      dateStr: oitiva.date,
      timeStr: oitiva.time,
      action: 'Agendamento Inicial',
      details: `Oitiva agendada para ${formatDateBR(oitiva.date)} às ${oitiva.time ? `${oitiva.time}h` : '10:00h'} (${oitiva.modality || 'Presencial'})`,
      procedureNumber: oitiva.procedureNumber,
      isInitial: true
    });

    timeline.sort((a, b) => b.timestamp - a.timestamp);
    return timeline;
  },

  /**
   * Limpa ESTRITAMENTE o histórico de uma única oitiva específica (por ID).
   * Garante isolamento absoluto:
   * - Nunca altera o histórico de outras oitivas (mesmo da mesma pessoa)
   * - Nunca exclui ou altera nenhuma outra oitiva do sistema
   * - Preserva intactos todos os dados cadastrais (nome, data, hora, status, procedimento, observações)
   */
  async clearOitivaHistory(oitivaId: string, currentUid?: string): Promise<void> {
    if (!oitivaId || typeof oitivaId !== 'string') {
      throw new Error('ID da oitiva inválido para limpeza de histórico.');
    }
    const targetUid = resolveTargetUidForMutation(currentUid);

    // Atualiza estritamente e exclusivamente a oitiva com este ID exato
    await this.update(
      oitivaId,
      {
        history: []
      },
      targetUid
    );
  },

  /**
   * Limpa o histórico com suporte a direcionamento estrito por oitivaId ou fallback seguro
   */
  async clearPersonHistory(personName: string, cpf?: string, currentUid?: string, specificOitivaId?: string): Promise<void> {
    if (specificOitivaId) {
      return this.clearOitivaHistory(specificOitivaId, currentUid);
    }
    const targetUid = resolveActiveUid(currentUid);
    const list = getLocalCache(targetUid);
    const cleanName = (personName || '').trim().toLowerCase();
    const cleanCpf = (cpf || '').replace(/\D/g, '');

    if (!cleanName && !cleanCpf) return;

    const matched = list.filter(o => {
      if (cleanCpf && o.cpf) {
        const itemCpf = o.cpf.replace(/\D/g, '');
        if (itemCpf && itemCpf === cleanCpf) return true;
      }
      if (cleanName && o.personName) {
        return o.personName.trim().toLowerCase() === cleanName;
      }
      return false;
    });

    for (const item of matched) {
      await this.update(
        item.id,
        {
          history: []
        },
        targetUid
      );
    }
  },

  /**
   * Exclui oitiva do usuário correspondente com preservação na lixeira e ponto de recuperação
   */
  async delete(id: string, currentUid?: string): Promise<void> {
    const targetUid = resolveTargetUidForMutation(currentUid);

    // 1. Localiza o item antes de excluir e envia para a lixeira de segurança
    const current = getLocalCache(targetUid);
    const itemToDelete = await findOitivaRecord(id, targetUid);
    if (itemToDelete) {
      try {
        const now = new Date();
        const trashKey = `oitivas_trash_bin_${targetUid}`;
        const existingTrashRaw = localStorage.getItem(trashKey);
        let trashList: any[] = [];
        if (existingTrashRaw) {
          try {
            trashList = JSON.parse(existingTrashRaw) || [];
          } catch {}
        }
        trashList = [{
          id: `trash_${itemToDelete.id}_${Date.now()}`,
          deletedAt: now.getTime(),
          deletedDateStr: now.toLocaleString('pt-BR'),
          deletedBy: getCurrentOperatorName(),
          oitiva: itemToDelete
        }, ...trashList].slice(0, 50);
        localStorage.setItem(trashKey, JSON.stringify(trashList));
      } catch (e) {
        console.warn("Aviso ao preservar na lixeira:", e);
      }
    }

    // 2. Atualização nos caches locais
    const updated = current.filter(item => item.id !== id);
    setLocalCache(targetUid, updated);
    removeFromAdminLocalCache(id);

    // 3. Exclusão no Firestore com retry robusto
    try {
      const docRef = doc(db, 'users', targetUid, 'oitivas', id);
      await executeFirestoreWithRetry(
        () => deleteDoc(docRef),
        { operationName: `deleteOitiva:${id}` }
      );
    } catch (err: any) {
      console.warn("Erro ao excluir do Firestore:", err);
      handleFirestoreError(err, OperationType.DELETE, `users/${targetUid}/oitivas/${id}`);
    }

    // 4. Exclusão no Realtime Database
    try {
      if (rtdb) {
        const itemRef = rtdbRef(rtdb, `users/${targetUid}/oitivas/${id}`);
        await rtdbRemove(itemRef);
      }
    } catch (rtdbErr) {
      console.warn("Erro ao excluir do RTDB:", rtdbErr);
    }
  },

  /**
   * Carrega lista isolada do usuário
   */
  async getAll(currentUid?: string): Promise<Oitiva[]> {
    const targetUid = resolveActiveUid(currentUid);

    try {
      const snapshot = await executeFirestoreWithRetry(
        () => getDocs(collection(db, 'users', targetUid, 'oitivas')),
        { operationName: `getAllOitivas:${targetUid}` }
      );
      if (!snapshot.empty) {
        const items: Oitiva[] = [];
        snapshot.forEach((docSnap) => {
          items.push(mapRawToOitiva(docSnap.id, docSnap.data(), targetUid));
        });
        const sorted = sortOitivas(items);
        setLocalCache(targetUid, sorted);
        return sorted;
      }
    } catch (err: any) {
      handleFirestoreError(err, OperationType.GET, `users/${targetUid}/oitivas`);
    }

    // Fallback RTDB
    try {
      if (rtdb) {
        const snap = await rtdbGet(rtdbRef(rtdb, `users/${targetUid}/oitivas`));
        if (snap.exists()) {
          const val = snap.val();
          const items: Oitiva[] = Object.entries(val).map(([id, data]: any) =>
            mapRawToOitiva(id, data, targetUid)
          );
          const sorted = sortOitivas(items);
          setLocalCache(targetUid, sorted);
          return sorted;
        }
      }
    } catch {}

    return getLocalCache(targetUid);
  },

  /**
   * Carrega TODAS as oitivas de TODOS os usuários (uso exclusivo de Administrador)
   */
  async getAllForAdmin(): Promise<Oitiva[]> {
    const usersDirectory = new Map<string, UserDirectoryEntry>();
    const mergedMap = new Map<string, Oitiva>();

    try {
      const [usersSnap, oitivasSnap] = await Promise.all([
        executeFirestoreWithRetry(() => getDocs(collection(db, 'users')), { operationName: 'adminGetUsers' }),
        executeFirestoreWithRetry(() => getDocs(collectionGroup(db, 'oitivas')), { operationName: 'adminGetAllOitivas' })
      ]);

      usersSnap.forEach((uDoc) => {
        const d = uDoc.data();
        usersDirectory.set(uDoc.id, {
          displayName: d.displayName || '',
          email: d.email || '',
          username: d.username || ''
        });
      });

      oitivasSnap.forEach((docSnap) => {
        const d = docSnap.data();
        const ownerFromPath = docSnap.ref.parent?.parent?.id;
        const ownerUid = (ownerFromPath && ownerFromPath.trim()) || (d.uid && String(d.uid).trim()) || DEFAULT_SHARED_GUEST_UID;
        const key = `${ownerUid}__${docSnap.id}`;
        mergedMap.set(key, mapRawToOitiva(docSnap.id, d, ownerUid));
      });
    } catch (err: any) {
      handleFirestoreError(err, OperationType.LIST, 'collectionGroup/oitivas');
    }

    try {
      if (rtdb) {
        const snap = await rtdbGet(rtdbRef(rtdb, 'users'));
        if (snap.exists()) {
          const val = snap.val();
          if (val && typeof val === 'object') {
            for (const [ownerUid, userNode] of Object.entries(val)) {
              if (!userNode || typeof userNode !== 'object') continue;
              const uData = userNode as any;
              const existingEntry = usersDirectory.get(ownerUid);
              if (!existingEntry || !existingEntry.displayName) {
                usersDirectory.set(ownerUid, {
                  displayName: uData.displayName || existingEntry?.displayName || '',
                  email: uData.email || existingEntry?.email || '',
                  username: uData.username || existingEntry?.username || ''
                });
              }
              if (uData.oitivas && typeof uData.oitivas === 'object') {
                for (const [oitivaId, rawOitiva] of Object.entries(uData.oitivas)) {
                  if (rawOitiva && typeof rawOitiva === 'object') {
                    const key = `${ownerUid}__${oitivaId}`;
                    if (!mergedMap.has(key)) {
                      mergedMap.set(key, mapRawToOitiva(oitivaId, rawOitiva, ownerUid));
                    }
                  }
                }
              }
            }
          }
        }
      }
    } catch {}

    if (mergedMap.size > 0) {
      const enriched = Array.from(mergedMap.values()).map((item) => ({
        ...item,
        createdBy: resolveCreatorFullNameFromDirectory(item, usersDirectory)
      }));
      const sorted = sortOitivas(enriched);
      setAdminLocalCache(sorted);
      return sorted;
    }

    return getAdminLocalCache();
  }
};
