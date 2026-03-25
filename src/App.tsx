/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, Component } from 'react';
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  Timestamp,
  doc,
  getDocFromServer,
  deleteDoc,
  updateDoc,
  setDoc,
  getDoc
} from 'firebase/firestore';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged,
  signOut,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updatePassword
} from 'firebase/auth';
import { db, auth, firebaseConfig } from './firebase';
import { 
  PlusCircle, 
  ArrowLeftRight, 
  BarChart3, 
  LogOut, 
  LogIn,
  AlertTriangle,
  Package,
  History,
  LayoutDashboard,
  Search,
  ChevronDown,
  Trash2,
  Settings,
  Users,
  UserPlus,
  Palette,
  Image as ImageIcon,
  Lock,
  Upload,
  Eye,
  EyeOff,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Toaster, toast } from 'sonner';

// --- Utility Functions ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface Material {
  id: string;
  nome: string;
  largura: number;
  comprimento: number;
  espessura: number;
  gramatura: number;
  estoqueMinimo: number;
  pedidoMinimo: number;
  tipo: string;
  createdAt: Timestamp;
}

interface Movimentacao {
  id: string;
  materialId: string;
  tipoMovimentacao: 'Entrada' | 'Saída';
  data: Timestamp;
  quantidade: number;
  osEmpenhada: string;
  createdAt: Timestamp;
}

// --- Types & Enums ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  // Only throw if it's a permission error or similar critical error
  if (errInfo.error.includes('permission-denied') || errInfo.error.includes('insufficient permissions')) {
    throw new Error(JSON.stringify(errInfo));
  }
}

interface UserProfile {
  uid: string;
  email: string;
  role: 'admin' | 'editor' | 'viewer';
  permissions: {
    canEditMaterials: boolean;
    canEditStock: boolean;
  };
}

interface AppSettings {
  primaryColor: string;
  logoUrl: string;
}

// --- Components ---

const Button = ({ 
  children, 
  onClick, 
  variant = 'primary', 
  className,
  type = 'button',
  disabled = false
}: { 
  children: React.ReactNode; 
  onClick?: () => void; 
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  className?: string;
  type?: 'button' | 'submit';
  disabled?: boolean;
}) => {
  const variants = {
    primary: 'bg-brand text-white hover:bg-brand-hover',
    secondary: 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'bg-transparent text-zinc-600 hover:bg-zinc-100',
    outline: 'bg-transparent border border-zinc-200 text-zinc-900 hover:bg-zinc-50'
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'px-4 py-2 rounded-lg font-medium transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        className
      )}
    >
      {children}
    </button>
  );
};

const Input = ({ 
  label, 
  id, 
  type = 'text', 
  value, 
  onChange, 
  readOnly = false,
  required = false,
  placeholder = '',
  step = 'any'
}: { 
  label: string; 
  id: string; 
  type?: string; 
  value: string | number; 
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  readOnly?: boolean;
  required?: boolean;
  placeholder?: string;
  step?: string;
}) => (
  <div className="flex flex-col gap-1.5 w-full">
    <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
      {label}
    </label>
    <input
      id={id}
      type={type}
      value={value}
      onChange={onChange}
      readOnly={readOnly}
      required={required}
      placeholder={placeholder}
      step={step}
      className={cn(
        'w-full px-4 py-2.5 rounded-xl border border-zinc-200 bg-white text-zinc-900 focus:outline-none focus:ring-2 focus:ring-brand/10 focus:border-brand transition-all',
        readOnly && 'bg-zinc-50 text-zinc-500 cursor-not-allowed'
      )}
    />
  </div>
);

const Select = ({ 
  label, 
  id, 
  value, 
  onChange, 
  options,
  required = false,
  placeholder = 'Selecione uma opção'
}: { 
  label: string; 
  id: string; 
  value: string; 
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
}) => (
  <div className="flex flex-col gap-1.5 w-full">
    <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
      {label}
    </label>
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={onChange}
        required={required}
        className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 bg-white text-zinc-900 appearance-none focus:outline-none focus:ring-2 focus:ring-brand/10 focus:border-brand transition-all"
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
    </div>
  </div>
);

// --- Error Boundary ---

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends (React.Component as any) {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    const { hasError, error } = this.state;
    if (hasError) {
      let errorMessage = "Ocorreu um erro inesperado.";
      try {
        if (error?.message) {
          const parsed = JSON.parse(error.message);
          if (parsed.error) errorMessage = `Erro de Permissão: ${parsed.operationType} em ${parsed.path}`;
        }
      } catch (e) {
        // Not a JSON error
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-6">
          <div className="max-w-md w-full bg-white p-8 rounded-3xl border border-zinc-200 shadow-xl text-center">
            <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <AlertTriangle className="w-8 h-8 text-red-600" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Ops! Algo deu errado</h2>
            <p className="text-zinc-500 mb-6">{errorMessage}</p>
            <Button onClick={() => window.location.reload()} className="w-full">Recarregar Aplicativo</Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// --- Confirm Modal ---

function ConfirmModal({ isOpen, onClose, onConfirm, title, message }: { isOpen: boolean; onClose: () => void; onConfirm: () => void; title: string; message: string }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl"
      >
        <h3 className="text-xl font-bold mb-2">{title}</h3>
        <p className="text-zinc-500 mb-8">{message}</p>
        <div className="flex gap-3">
          <Button variant="ghost" onClick={onClose} className="flex-1">Cancelar</Button>
          <Button onClick={onConfirm} className="flex-1 bg-red-600 hover:bg-red-700">Confirmar</Button>
        </div>
      </motion.div>
    </div>
  );
}

// --- Main App ---

function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const cleanUsername = username.toLowerCase().replace(/\s+/g, '');
      const email = cleanUsername.includes('@') ? cleanUsername : `${cleanUsername}@polionda.local`;
      await signInWithEmailAndPassword(auth, email, password);
      toast.success('Bem-vindo de volta!');
    } catch (error: any) {
      console.error("Auth error:", error);
      let message = error.message || 'Erro na autenticação';
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        message = 'Usuário ou senha incorretos';
      }
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
      toast.success('Login com Google realizado!');
    } catch (error: any) {
      console.error("Google auth error:", error);
      toast.error('Erro ao entrar com Google');
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md bg-white p-8 rounded-3xl border border-zinc-200 shadow-xl"
      >
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-brand rounded-2xl flex items-center justify-center shadow-lg shadow-brand/20 mb-4">
            <Package className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">CONTROLE DE POLIONDAS</h1>
          <p className="text-zinc-500 text-sm">Gestão de Estoque Inteligente</p>
        </div>

        <form onSubmit={handleAuth} className="space-y-4">
          <Input 
            label="Usuário" 
            id="username" 
            type="text" 
            value={username} 
            onChange={e => setUsername(e.target.value)} 
            required 
            placeholder="Digite seu usuário"
          />
          <Input 
            label="Senha" 
            id="password" 
            type="password" 
            value={password} 
            onChange={e => setPassword(e.target.value)} 
            required 
          />
          
          <Button type="submit" disabled={loading} className="w-full py-3 rounded-xl">
            {loading ? 'Processando...' : 'Entrar'}
          </Button>
        </form>

        <div className="mt-6 flex flex-col gap-4">
          <div className="relative">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-zinc-100"></div></div>
            <div className="relative flex justify-center text-xs uppercase"><span className="bg-white px-2 text-zinc-400">Ou continue com</span></div>
          </div>

          <Button variant="outline" onClick={handleGoogleLogin} className="w-full py-3 rounded-xl">
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="Google" />
            Google
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

function SettingsView({ settings, onSave }: { settings: AppSettings; onSave: (s: AppSettings) => void }) {
  const [localSettings, setLocalSettings] = useState(settings);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) return toast.error('As senhas não coincidem');
    if (newPassword.length < 6) return toast.error('A senha deve ter pelo menos 6 caracteres');
    
    setIsUpdatingPassword(true);
    try {
      if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
        toast.success('Senha atualizada com sucesso!');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (error: any) {
      console.error("Erro ao atualizar senha:", error);
      toast.error(error.message || 'Erro ao atualizar senha');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 1024 * 1024) {
        return toast.error('A imagem deve ter no máximo 1MB');
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setLocalSettings({ ...localSettings, logoUrl: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">Configurações e Perfil</h2>
        <p className="text-zinc-500 mt-1">Ajuste a identidade visual e gerencie sua conta.</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm space-y-6">
          <h3 className="text-lg font-bold">Personalização</h3>
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-zinc-400">
              <Palette className="w-4 h-4" />
              Cor da Marca
            </div>
            <div className="grid grid-cols-5 gap-3">
              {['#4169E1', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#16a34a', '#0891b2', '#18181b', '#4b5563'].map(color => (
                <button
                  key={color}
                  onClick={() => setLocalSettings({ ...localSettings, primaryColor: color })}
                  className={cn(
                    "w-full aspect-square rounded-xl border-2 transition-all",
                    localSettings.primaryColor === color ? "border-zinc-900 scale-110 shadow-lg" : "border-transparent hover:scale-105"
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-6 border-t border-zinc-100">
            <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-zinc-400">
              <ImageIcon className="w-4 h-4" />
              Logomarca
            </div>
            <div className="space-y-3">
              <label className="block w-full cursor-pointer">
                <div className="flex items-center justify-center w-full h-32 border-2 border-dashed border-zinc-200 rounded-2xl hover:border-brand hover:bg-zinc-50 transition-all overflow-hidden group">
                  {localSettings.logoUrl ? (
                    <img src={localSettings.logoUrl} alt="Preview" className="h-full w-full object-contain p-4" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-zinc-400 group-hover:text-brand">
                      <Upload className="w-8 h-8" />
                      <span className="text-xs font-bold uppercase tracking-widest">Upload de Imagem</span>
                    </div>
                  )}
                </div>
                <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
              </label>
              <Input 
                label="Ou use uma URL" 
                id="logoUrl" 
                value={localSettings.logoUrl.startsWith('data:') ? '' : localSettings.logoUrl} 
                onChange={e => setLocalSettings({ ...localSettings, logoUrl: e.target.value })} 
                placeholder="https://exemplo.com/logo.png"
              />
            </div>
          </div>

          <div className="pt-6 border-t border-zinc-100">
            <Button onClick={() => onSave(localSettings)} className="w-full py-3 rounded-xl">
              Salvar Alterações Visuais
            </Button>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-zinc-900 text-white p-8 rounded-3xl shadow-xl">
            <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-6">Prévia da Interface</h3>
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: localSettings.primaryColor }}>
                  <Package className="w-5 h-5 text-white" />
                </div>
                <span className="font-bold">CONTROLE DE POLIONDAS</span>
              </div>
              <div className="h-10 w-full rounded-xl" style={{ backgroundColor: localSettings.primaryColor }}></div>
              <div className="flex gap-2">
                <div className="h-8 w-20 rounded-lg bg-white/10"></div>
                <div className="h-8 w-20 rounded-lg bg-white/10"></div>
              </div>
            </div>
          </div>

          <div className="bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm space-y-6">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Lock className="w-5 h-5" />
              Alterar Minha Senha
            </h3>
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <Input 
                label="Nova Senha" 
                id="newPass" 
                type="password" 
                value={newPassword} 
                onChange={e => setNewPassword(e.target.value)} 
                required 
              />
              <Input 
                label="Confirmar Nova Senha" 
                id="confirmPass" 
                type="password" 
                value={confirmPassword} 
                onChange={e => setConfirmPassword(e.target.value)} 
                required 
              />
              <Button type="submit" disabled={isUpdatingPassword} className="w-full py-3 rounded-xl">
                {isUpdatingPassword ? 'Atualizando...' : 'Atualizar Senha'}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

function UsuariosView({ users, onUpdateRole, onDeleteUser }: { 
  users: UserProfile[]; 
  onUpdateRole: (uid: string, role: UserProfile['role'], permissions: UserProfile['permissions']) => void;
  onDeleteUser: (uid: string) => void;
}) {
  const [newUsername, setNewUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      // Use a secondary Firebase app to create users without logging out the current admin
      const { initializeApp, deleteApp } = await import('firebase/app');
      const { getAuth, createUserWithEmailAndPassword, signOut: secondarySignOut } = await import('firebase/auth');
      
      const secondaryAppName = `Secondary_${Date.now()}`;
      const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
      const secondaryAuth = getAuth(secondaryApp);
      
      const cleanUsername = newUsername.toLowerCase().replace(/\s+/g, '');
      const email = `${cleanUsername}@polionda.local`;
      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, email, newUserPassword);
      
      const newProfile: UserProfile = {
        uid: userCredential.user.uid,
        email: email,
        role: 'viewer',
        permissions: {
          canEditMaterials: false,
          canEditStock: false
        }
      };
      await setDoc(doc(db, 'users', userCredential.user.uid), newProfile);
      
      await secondarySignOut(secondaryAuth);
      await deleteApp(secondaryApp);
      
      toast.success('Usuário criado com sucesso!');
      setNewUsername('');
      setNewUserPassword('');
    } catch (error: any) {
      console.error("Erro ao criar usuário:", error);
      let message = 'Erro ao criar usuário';
      if (error.code === 'auth/email-already-in-use') message = 'Este usuário já existe.';
      if (error.code === 'auth/weak-password') message = 'A senha é muito fraca.';
      if (error.code === 'auth/operation-not-allowed') message = 'O provedor de E-mail/Senha não está ativado no Firebase Console.';
      toast.error(message);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">Gestão de Usuários</h2>
        <p className="text-zinc-500 mt-1">Gerencie quem pode acessar e editar o estoque.</p>
      </header>

      <div className="bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm">
        <h3 className="text-lg font-bold mb-4">Cadastrar Novo Usuário</h3>
        <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input 
            label="Usuário" 
            id="newUsername" 
            value={newUsername} 
            onChange={e => setNewUsername(e.target.value)} 
            required 
            placeholder="Ex: joao.silva"
          />
          <Input 
            label="Senha" 
            id="newPassword" 
            type="password" 
            value={newUserPassword} 
            onChange={e => setNewUserPassword(e.target.value)} 
            required 
          />
          <div className="flex items-end">
            <Button type="submit" disabled={isCreating} className="w-full py-3 rounded-xl">
              {isCreating ? 'Criando...' : 'Cadastrar Usuário'}
            </Button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-3xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50 border-bottom border-zinc-100">
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Usuário</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Função</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Permissões de Editor</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {users.map(u => (
                <tr key={u.uid} className="hover:bg-zinc-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <p className="font-bold text-sm">{u.email.includes('@polionda.local') ? u.email.split('@')[0] : u.email}</p>
                    <p className="text-[10px] text-zinc-400 font-mono">{u.uid}</p>
                  </td>
                  <td className="px-6 py-4">
                    <select
                      value={u.role}
                      onChange={(e) => onUpdateRole(u.uid, e.target.value as any, u.permissions)}
                      className="text-sm bg-zinc-100 border-none rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-brand/20"
                    >
                      <option value="admin">Administrador</option>
                      <option value="editor">Editor</option>
                      <option value="viewer">Visualizador</option>
                    </select>
                  </td>
                  <td className="px-6 py-4">
                    {u.role === 'editor' ? (
                      <div className="flex gap-4">
                        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={u.permissions.canEditMaterials} 
                            onChange={(e) => onUpdateRole(u.uid, u.role, { ...u.permissions, canEditMaterials: e.target.checked })}
                            className="rounded border-zinc-300 text-brand focus:ring-brand"
                          />
                          Materiais
                        </label>
                        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={u.permissions.canEditStock} 
                            onChange={(e) => onUpdateRole(u.uid, u.role, { ...u.permissions, canEditStock: e.target.checked })}
                            className="rounded border-zinc-300 text-brand focus:ring-brand"
                          />
                          Estoque
                        </label>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-400 italic">
                        {u.role === 'admin' ? 'Acesso Total' : 'Somente Leitura'}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex justify-center gap-2">
                      <div className={cn(
                        "p-2 rounded-lg",
                        u.role === 'admin' ? "bg-amber-100 text-amber-600" : "bg-zinc-100 text-zinc-400"
                      )}>
                        {u.role === 'admin' ? <ShieldCheck className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </div>
                      <Button 
                        variant={confirmingDelete === u.uid ? "danger" : "ghost"} 
                        onClick={() => {
                          if (confirmingDelete === u.uid) {
                            onDeleteUser(u.uid);
                            setConfirmingDelete(null);
                          } else {
                            setConfirmingDelete(u.uid);
                            setTimeout(() => setConfirmingDelete(null), 3000);
                          }
                        }}
                        className={cn(
                          "p-2 rounded-lg transition-all",
                          confirmingDelete === u.uid ? "bg-red-600 text-white" : "text-red-400 hover:text-red-600 hover:bg-red-50"
                        )}
                      >
                        {confirmingDelete === u.uid ? <ShieldAlert className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function RelatorioDetalhado({ materiais, movimentacoes }: { materiais: Material[]; movimentacoes: Movimentacao[] }) {
  const [searchTerm, setSearchTerm] = useState('');

  const reportData = useMemo(() => {
    // Group movements by material and show detailed history
    return movimentacoes
      .map(mov => {
        const material = materiais.find(m => m.id === mov.materialId);
        if (!material) return null;

        // Calculate current stock for this material (at the time of this report, but we'll show current)
        const materialMovs = movimentacoes.filter(m => m.materialId === mov.materialId);
        const entradas = materialMovs.filter(m => m.tipoMovimentacao === 'Entrada').reduce((acc, curr) => acc + curr.quantidade, 0);
        const saidas = materialMovs.filter(m => m.tipoMovimentacao === 'Saída').reduce((acc, curr) => acc + curr.quantidade, 0);
        const estoqueAtual = entradas - saidas;

        return {
          id: mov.id,
          materialNome: material.nome,
          tipoMaterial: material.tipo,
          estoqueAtual,
          quantidadeEntrada: mov.tipoMovimentacao === 'Entrada' ? mov.quantidade : '-',
          osEntrada: mov.tipoMovimentacao === 'Entrada' ? mov.osEmpenhada || '-' : '-',
          dataEntrada: mov.tipoMovimentacao === 'Entrada' ? (mov.data as any).toDate().toLocaleDateString('pt-BR') : '-',
          quantidadeSaida: mov.tipoMovimentacao === 'Saída' ? mov.quantidade : '-',
          osSaida: mov.tipoMovimentacao === 'Saída' ? mov.osEmpenhada || '-' : '-',
          dataSaida: mov.tipoMovimentacao === 'Saída' ? (mov.data as any).toDate().toLocaleDateString('pt-BR') : '-',
          timestamp: (mov.data as any).toDate().getTime()
        };
      })
      .filter((item): item is any => item !== null)
      .filter(item => 
        item.materialNome.toLowerCase().includes(searchTerm.toLowerCase()) || 
        item.tipoMaterial.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.osEntrada.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.osSaida.toLowerCase().includes(searchTerm.toLowerCase())
      )
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [materiais, movimentacoes, searchTerm]);

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Relatório Detalhado</h2>
          <p className="text-zinc-500 mt-1">Histórico completo de entradas e saídas por material.</p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <input 
            type="text" 
            placeholder="Buscar material ou OS..." 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand/10 focus:border-brand transition-all"
          />
        </div>
      </header>

      <div className="bg-white rounded-3xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50 border-bottom border-zinc-100">
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Material</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Tipo</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">Qtd. Entrada</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">OS Entrada</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">Data Entrada</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">Qtd. Saída</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">OS Saída</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">Data Saída</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-right">Estoque Atual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {reportData.map(item => (
                <tr key={item.id} className="hover:bg-zinc-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <p className="font-mono font-bold text-sm">{item.materialNome}</p>
                  </td>
                  <td className="px-6 py-4 text-sm text-zinc-600">{item.tipoMaterial}</td>
                  <td className="px-6 py-4 text-sm text-center text-green-600 font-medium">{item.quantidadeEntrada !== '-' ? `+${item.quantidadeEntrada}` : '-'}</td>
                  <td className="px-6 py-4 text-sm text-center text-zinc-600">{item.osEntrada}</td>
                  <td className="px-6 py-4 text-sm text-center text-zinc-400">{item.dataEntrada}</td>
                  <td className="px-6 py-4 text-sm text-center text-red-600 font-medium">{item.quantidadeSaida !== '-' ? `-${item.quantidadeSaida}` : '-'}</td>
                  <td className="px-6 py-4 text-sm text-center text-zinc-600">{item.osSaida}</td>
                  <td className="px-6 py-4 text-sm text-center text-zinc-400">{item.dataSaida}</td>
                  <td className="px-6 py-4 text-sm font-bold text-right text-zinc-900">{item.estoqueAtual}</td>
                </tr>
              ))}
              {reportData.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-zinc-400 italic">
                    Nenhuma movimentação encontrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'cadastro' | 'movimentacao' | 'relatorio' | 'relatorio-detalhado' | 'usuarios' | 'configuracoes'>('relatorio');
  const [materialToEdit, setMaterialToEdit] = useState<Material | null>(null);
  
  const [materiais, setMateriais] = useState<Material[]>([]);
  const [movimentacoes, setMovimentacoes] = useState<Movimentacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    primaryColor: '#4169E1',
    logoUrl: ''
  });

  // --- Auth & User Profile ---
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          // Check for profile
          const docRef = doc(db, 'users', u.uid);
          const docSnap = await getDoc(docRef);
          
          if (docSnap.exists()) {
            setUserProfile(docSnap.data() as UserProfile);
          } else {
            // Create default profile
            const isInitialAdmin = u.email === 'gestao.qualidade.sks@gmail.com';
            const newProfile: UserProfile = {
              uid: u.uid,
              email: u.email || '',
              role: isInitialAdmin ? 'admin' : 'viewer',
              permissions: {
                canEditMaterials: isInitialAdmin,
                canEditStock: isInitialAdmin
              }
            };
            await setDoc(docRef, newProfile);
            setUserProfile(newProfile);
          }
        } catch (error) {
          console.error('Error fetching/creating user profile:', error);
          if (error instanceof Error && (error.message.includes('permission-denied') || error.message.includes('insufficient permissions'))) {
             handleFirestoreError(error, OperationType.GET, `users/${u.uid}`);
          }
          toast.error('Erro ao carregar perfil de usuário.');
        }
      } else {
        setUserProfile(null);
      }
    });
    return unsub;
  }, []);

  // --- Settings ---
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'global'), (doc) => {
      if (doc.exists()) {
        const data = doc.data() as AppSettings;
        setSettings(data);
        document.documentElement.style.setProperty('--color-brand', data.primaryColor);
        // Calculate a darker hover color
        const hoverColor = data.primaryColor + 'ee'; // Simple alpha reduction for hover
        document.documentElement.style.setProperty('--color-brand-hover', hoverColor);
      }
    });
    return unsub;
  }, []);

  // --- Users List (Admin only) ---
  useEffect(() => {
    if (userProfile?.role !== 'admin') {
      setUsers([]);
      return;
    }
    const unsub = onSnapshot(collection(db, 'users'), (snapshot) => {
      setUsers(snapshot.docs.map(doc => doc.data() as UserProfile));
    });
    return unsub;
  }, [userProfile]);

  const handleUpdateUserRole = async (uid: string, role: UserProfile['role'], permissions: UserProfile['permissions']) => {
    try {
      await setDoc(doc(db, 'users', uid), { role, permissions }, { merge: true });
      toast.success('Permissões atualizadas!');
    } catch (error) {
      console.error("Erro ao atualizar permissões:", error);
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      toast.error('Erro ao atualizar permissões');
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (uid === user?.uid) {
      return toast.error('Você não pode excluir seu próprio usuário.');
    }
    
    try {
      await deleteDoc(doc(db, 'users', uid));
      toast.success('Usuário excluído com sucesso!');
    } catch (error) {
      console.error("Erro ao excluir usuário:", error);
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
      toast.error('Erro ao excluir usuário');
    }
  };

  const handleSaveSettings = async (newSettings: AppSettings) => {
    try {
      await setDoc(doc(db, 'settings', 'global'), newSettings);
      toast.success('Configurações salvas!');
    } catch (error) {
      console.error("Erro ao salvar configurações:", error);
      handleFirestoreError(error, OperationType.WRITE, 'settings/global');
      toast.error('Erro ao salvar configurações');
    }
  };

  // --- Initial Data ---
  useEffect(() => {
    if (!user) {
      setMateriais([]);
      setMovimentacoes([]);
      setLoading(false);
      return;
    }

    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Erro de conexão com o Firebase.");
        }
      }
    };
    testConnection();

    const qMateriais = collection(db, 'materiais');
    const unsubMateriais = onSnapshot(qMateriais, (snapshot) => {
      const mats = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Material));
      // Sort in memory to avoid index issues and ensure all materials appear
      mats.sort((a, b) => {
        const dateA = (a.createdAt as any)?.toDate?.()?.getTime() || 0;
        const dateB = (b.createdAt as any)?.toDate?.()?.getTime() || 0;
        return dateB - dateA;
      });
      setMateriais(mats);
      setLoading(false);
    }, (error) => {
      console.error("Erro ao carregar materiais:", error);
      handleFirestoreError(error, OperationType.LIST, 'materiais');
    });

    const qMovs = query(collection(db, 'movimentacoes'), orderBy('data', 'desc'));
    const unsubMovs = onSnapshot(qMovs, (snapshot) => {
      setMovimentacoes(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Movimentacao)));
    }, (error) => {
      console.error("Erro ao carregar movimentações:", error);
      handleFirestoreError(error, OperationType.LIST, 'movimentacoes');
    });

    return () => {
      unsubMateriais();
      unsubMovs();
    };
  }, [user]);

  // --- Notification Logic ---
  const stats = useMemo(() => {
    return materiais.map(m => {
      const materialMovs = movimentacoes.filter(mov => mov.materialId === m.id);
      const entradas = materialMovs.filter(mov => mov.tipoMovimentacao === 'Entrada').reduce((acc, curr) => acc + curr.quantidade, 0);
      const saidas = materialMovs.filter(mov => mov.tipoMovimentacao === 'Saída').reduce((acc, curr) => acc + curr.quantidade, 0);
      const estoqueAtual = entradas - saidas;
      const isLowStock = estoqueAtual <= m.estoqueMinimo;

      return {
        ...m,
        entradas,
        saidas,
        estoqueAtual,
        isLowStock
      };
    });
  }, [materiais, movimentacoes]);

  const [notifiedMaterials, setNotifiedMaterials] = useState<Set<string>>(new Set());

  useEffect(() => {
    stats.forEach(s => {
      if (s.isLowStock && !notifiedMaterials.has(s.id)) {
        // Visual Notification
        toast.error(`Estoque Baixo: ${s.nome}`, {
          description: `Estoque atual (${s.estoqueAtual}) atingiu o mínimo (${s.estoqueMinimo}).`,
          duration: 10000,
        });

        setNotifiedMaterials(prev => new Set(prev).add(s.id));
      } else if (!s.isLowStock && notifiedMaterials.has(s.id)) {
        // Reset notification if stock is replenished
        setNotifiedMaterials(prev => {
          const next = new Set(prev);
          next.delete(s.id);
          return next;
        });
      }
    });
  }, [stats, notifiedMaterials]);

  if (!user) return <Login />;
  if (!userProfile) return <div className="min-h-screen flex items-center justify-center">Carregando perfil...</div>;

  const isAdmin = userProfile.role === 'admin';
  const canEditMaterials = isAdmin || (userProfile.role === 'editor' && userProfile.permissions.canEditMaterials);
  const canEditStock = isAdmin || (userProfile.role === 'editor' && userProfile.permissions.canEditStock);

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#F8F9FA] text-zinc-900 font-sans selection:bg-brand selection:text-white">
        <Toaster position="top-right" richColors />
        {/* Sidebar / Nav */}
        <nav className="fixed bottom-0 left-0 right-0 md:top-0 md:bottom-auto md:h-screen md:w-72 bg-white border-t md:border-t-0 md:border-r border-zinc-200 z-50 px-4 py-4 md:py-8 flex md:flex-col justify-between">
          <div className="flex md:flex-col gap-2 w-full">
            <div className="hidden md:flex items-center gap-3 px-4 mb-10">
              {settings.logoUrl ? (
                <img src={settings.logoUrl} alt="Logo" className="h-10 w-auto object-contain" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-10 h-10 bg-brand rounded-xl flex items-center justify-center shadow-lg shadow-brand/20">
                  <Package className="w-6 h-6 text-white" />
                </div>
              )}
              <span className="font-bold text-xl tracking-tight">CONTROLE DE POLIONDAS</span>
            </div>

            <NavButton 
              active={activeTab === 'relatorio'} 
              onClick={() => setActiveTab('relatorio')}
              icon={<LayoutDashboard className="w-5 h-5" />}
              label="Dashboard"
            />
            <NavButton 
              active={activeTab === 'relatorio-detalhado'} 
              onClick={() => setActiveTab('relatorio-detalhado')}
              icon={<BarChart3 className="w-5 h-5" />}
              label="Relatório Detalhado"
            />
            {canEditMaterials && (
              <NavButton 
                active={activeTab === 'cadastro'} 
                onClick={() => setActiveTab('cadastro')}
                icon={<PlusCircle className="w-5 h-5" />}
                label="Cadastro"
              />
            )}
            <NavButton 
              active={activeTab === 'movimentacao'} 
              onClick={() => setActiveTab('movimentacao')}
              icon={<ArrowLeftRight className="w-5 h-5" />}
              label="Movimentação"
            />
            {isAdmin && (
              <>
                <div className="h-px bg-zinc-100 my-4 hidden md:block" />
                <NavButton 
                  active={activeTab === 'usuarios'} 
                  onClick={() => setActiveTab('usuarios')}
                  icon={<Users className="w-5 h-5" />}
                  label="Usuários"
                />
                <NavButton 
                  active={activeTab === 'configuracoes'} 
                  onClick={() => setActiveTab('configuracoes')}
                  icon={<Settings className="w-5 h-5" />}
                  label="Ajustes"
                />
              </>
            )}
          </div>

          <div className="hidden md:flex flex-col gap-4 px-4 pt-8 border-t border-zinc-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-zinc-100 rounded-full flex items-center justify-center">
                {isAdmin ? <ShieldCheck className="w-5 h-5 text-brand" /> : <Package className="w-5 h-5 text-zinc-400" />}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold truncate">{user.email}</span>
                <span className="text-xs text-zinc-400 truncate capitalize">{userProfile.role}</span>
              </div>
            </div>
            <Button variant="ghost" onClick={() => signOut(auth)} className="w-full justify-start text-red-600 hover:bg-red-50 hover:text-red-700">
              <LogOut className="w-4 h-4" />
              Sair
            </Button>
          </div>
        </nav>

        {/* Main Content */}
        <main className="md:ml-72 pb-24 md:pb-12 p-4 md:p-10">
          <div className="max-w-6xl mx-auto">
            <AnimatePresence mode="wait">
              {activeTab === 'cadastro' && canEditMaterials && (
                <motion.div
                  key="cadastro"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <MaterialForm materiais={materiais} canEdit={canEditMaterials} materialToEdit={materialToEdit} onCancelEdit={() => setMaterialToEdit(null)} />
                </motion.div>
              )}

              {activeTab === 'relatorio-detalhado' && (
                <motion.div
                  key="relatorio-detalhado"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <RelatorioDetalhado materiais={materiais} movimentacoes={movimentacoes} />
                </motion.div>
              )}

              {activeTab === 'movimentacao' && (
                <motion.div
                  key="movimentacao"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <MovimentacaoForm materiais={materiais} canEdit={canEditStock} />
                </motion.div>
              )}

              {activeTab === 'relatorio' && (
                <motion.div
                  key="relatorio"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <Dashboard materiais={materiais} movimentacoes={movimentacoes} isAdmin={isAdmin} />
                </motion.div>
              )}

              {activeTab === 'usuarios' && isAdmin && (
                <motion.div
                  key="usuarios"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <UsuariosView users={users} onUpdateRole={handleUpdateUserRole} onDeleteUser={handleDeleteUser} />
                </motion.div>
              )}

              {activeTab === 'configuracoes' && isAdmin && (
                <motion.div
                  key="configuracoes"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <SettingsView settings={settings} onSave={handleSaveSettings} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex-1 md:flex-none flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 font-medium',
        active 
          ? 'bg-brand text-white shadow-lg shadow-brand/20' 
          : 'text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900'
      )}
    >
      {icon}
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}

// --- Tab Components ---

function MaterialForm({ materiais, canEdit, materialToEdit, onCancelEdit }: { materiais: Material[]; canEdit: boolean; materialToEdit: Material | null; onCancelEdit: () => void }) {
  const [formData, setFormData] = useState({
    largura: '',
    comprimento: '',
    espessura: '',
    gramatura: '',
    estoqueMinimo: '',
    tipo: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (materialToEdit) {
      setFormData({
        largura: materialToEdit.largura.toString(),
        comprimento: materialToEdit.comprimento.toString(),
        espessura: materialToEdit.espessura.toString(),
        gramatura: materialToEdit.gramatura.toString(),
        estoqueMinimo: materialToEdit.estoqueMinimo.toString(),
        tipo: materialToEdit.tipo
      });
    } else {
      setFormData({ largura: '', comprimento: '', espessura: '', gramatura: '', estoqueMinimo: '', tipo: '' });
    }
  }, [materialToEdit]);

  const materialNome = useMemo(() => {
    if (!formData.comprimento || !formData.largura || !formData.espessura || !formData.gramatura) return '-';
    return `${formData.largura}x${formData.comprimento}-${formData.espessura}-${formData.gramatura}`;
  }, [formData]);

  const pedidoMinimo = useMemo(() => {
    const l = parseFloat(formData.largura);
    const c = parseFloat(formData.comprimento);
    const g = parseFloat(formData.gramatura);
    if (isNaN(l) || isNaN(c) || isNaN(g) || l === 0 || c === 0 || g === 0) return 0;
    const pesoChapa = (l * c * g) / 1000000000;
    return Math.ceil(200 / pesoChapa);
  }, [formData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return toast.error('Você não tem permissão para cadastrar materiais.');
    setIsSubmitting(true);
    try {
      const data = {
        nome: materialNome,
        largura: parseFloat(formData.largura),
        comprimento: parseFloat(formData.comprimento),
        espessura: parseFloat(formData.espessura),
        gramatura: parseFloat(formData.gramatura),
        estoqueMinimo: parseFloat(formData.estoqueMinimo),
        pedidoMinimo: pedidoMinimo,
        tipo: formData.tipo,
        updatedAt: Timestamp.now()
      };

      if (materialToEdit) {
        await updateDoc(doc(db, 'materiais', materialToEdit.id), data);
        toast.success('Material atualizado com sucesso!');
        onCancelEdit();
      } else {
        await addDoc(collection(db, 'materiais'), {
          ...data,
          createdAt: Timestamp.now()
        });
        setFormData({ largura: '', comprimento: '', espessura: '', gramatura: '', estoqueMinimo: '', tipo: '' });
        toast.success('Material cadastrado com sucesso!');
      }
    } catch (error) {
      console.error("Erro ao salvar material:", error);
      handleFirestoreError(error, materialToEdit ? OperationType.UPDATE : OperationType.CREATE, 'materiais');
      toast.error('Erro ao salvar material.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">{materialToEdit ? 'Editar Material' : 'Cadastro de Materiais'}</h2>
          <p className="text-zinc-500 mt-1">{materialToEdit ? 'Atualize as informações do material selecionado.' : 'Registre novas chapas de polionda no catálogo.'}</p>
        </div>
        {materialToEdit && (
          <Button variant="outline" onClick={onCancelEdit} className="rounded-xl">
            Cancelar Edição
          </Button>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Input 
              label="Largura (Altura) (mm)" 
              id="largura" 
              type="number" 
              value={formData.largura} 
              onChange={e => setFormData({...formData, largura: e.target.value})} 
              required 
              readOnly={!canEdit}
            />
            <Input 
              label="Comprimento (Alvéolo) (mm)" 
              id="comprimento" 
              type="number" 
              value={formData.comprimento} 
              onChange={e => setFormData({...formData, comprimento: e.target.value})} 
              required 
              readOnly={!canEdit}
            />
            <Input 
              label="Espessura (mm)" 
              id="espessura" 
              type="number" 
              value={formData.espessura} 
              onChange={e => setFormData({...formData, espessura: e.target.value})} 
              required 
              readOnly={!canEdit}
            />
            <Input 
              label="Gramatura (g/m²)" 
              id="gramatura" 
              type="number" 
              value={formData.gramatura} 
              onChange={e => setFormData({...formData, gramatura: e.target.value})} 
              required 
              readOnly={!canEdit}
            />
            <Input 
              label="Estoque Mínimo" 
              id="estoqueMinimo" 
              type="number" 
              value={formData.estoqueMinimo} 
              onChange={e => setFormData({...formData, estoqueMinimo: e.target.value})} 
              required 
              readOnly={!canEdit}
            />
            <Input 
              label="Tipo" 
              id="tipo" 
              value={formData.tipo} 
              onChange={e => setFormData({...formData, tipo: e.target.value})} 
              required 
              placeholder="Ex: Corrugado, Especial..."
              readOnly={!canEdit}
            />
          </div>

          <div className="pt-6 border-t border-zinc-100 flex justify-end gap-3">
            {materialToEdit && (
              <Button variant="ghost" onClick={onCancelEdit} disabled={isSubmitting} className="px-6 rounded-2xl">
                Cancelar
              </Button>
            )}
            <Button type="submit" disabled={isSubmitting || !canEdit} className="px-10 py-3.5 rounded-2xl">
              {!canEdit ? 'Somente Leitura' : isSubmitting ? 'Salvando...' : materialToEdit ? 'Atualizar Material' : 'Cadastrar Material'}
            </Button>
          </div>
        </form>

        <div className="space-y-6">
          <div className="bg-brand text-white p-8 rounded-3xl shadow-xl shadow-brand/20">
            <h3 className="text-sm font-semibold uppercase tracking-widest text-white/60 mb-6">Prévia do Registro</h3>
            <div className="space-y-6">
              <div>
                <span className="text-xs text-zinc-500 uppercase font-bold tracking-tighter">Nome do Material</span>
                <p className="text-2xl font-mono font-bold mt-1 break-all">{materialNome}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-xs text-zinc-500 uppercase font-bold tracking-tighter">Pedido Mín.</span>
                  <p className="text-xl font-mono font-bold mt-1">{pedidoMinimo}</p>
                </div>
                <div>
                  <span className="text-xs text-zinc-500 uppercase font-bold tracking-tighter">Tipo</span>
                  <p className="text-xl font-bold mt-1 truncate">{formData.tipo || '-'}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-zinc-200">
            <h4 className="font-bold mb-4 flex items-center gap-2">
              <History className="w-4 h-4" />
              Recém Adicionados
            </h4>
            <div className="space-y-3">
              {materiais.slice(0, 3).map(m => (
                <div key={m.id} className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
                  <p className="text-sm font-bold truncate">{m.nome}</p>
                  <p className="text-xs text-zinc-400">{m.tipo}</p>
                </div>
              ))}
              {materiais.length === 0 && <p className="text-xs text-zinc-400 italic">Nenhum material cadastrado.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MovimentacaoForm({ materiais, canEdit }: { materiais: Material[]; canEdit: boolean }) {
  const [materialId, setMaterialId] = useState('');
  const [tipoMov, setTipoMov] = useState<'Entrada' | 'Saída'>('Entrada');
  const [data, setData] = useState(new Date().toISOString().split('T')[0]);
  const [quantidade, setQuantidade] = useState('');
  const [os, setOs] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedMaterial = useMemo(() => materiais.find(m => m.id === materialId), [materialId, materiais]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return toast.error('Você não tem permissão para registrar movimentações.');
    if (!materialId) return alert('Selecione um material');
    
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'movimentacoes'), {
        materialId,
        tipoMovimentacao: tipoMov,
        data: Timestamp.fromDate(new Date(data + 'T12:00:00')),
        quantidade: parseFloat(quantidade),
        osEmpenhada: os,
        createdAt: Timestamp.now()
      });
      setQuantidade('');
      setOs('');
      toast.success('Movimentação registrada!');
    } catch (error) {
      console.error("Erro ao registrar movimentação:", error);
      handleFirestoreError(error, OperationType.CREATE, 'movimentacoes');
      toast.error('Erro ao registrar movimentação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">Movimentação de Estoque</h2>
        <p className="text-zinc-500 mt-1">Registre entradas e saídas de chapas.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm space-y-8">
          <div className="space-y-6">
            <Select 
              label="Selecionar Material" 
              id="material" 
              value={materialId} 
              onChange={e => setMaterialId(e.target.value)} 
              options={materiais.map(m => ({ value: m.id, label: m.nome }))}
              required
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Tipo de Movimentação</label>
                <div className="flex p-1 bg-zinc-100 rounded-xl">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setTipoMov('Entrada')}
                    className={cn(
                      'flex-1 py-2 rounded-lg text-sm font-bold transition-all',
                      tipoMov === 'Entrada' ? 'bg-white text-green-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700',
                      !canEdit && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    Entrada
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setTipoMov('Saída')}
                    className={cn(
                      'flex-1 py-2 rounded-lg text-sm font-bold transition-all',
                      tipoMov === 'Saída' ? 'bg-white text-red-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700',
                      !canEdit && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    Saída
                  </button>
                </div>
              </div>
              <Input label="Data" id="data" type="date" value={data} onChange={e => setData(e.target.value)} required readOnly={!canEdit} />
              <Input label="Quantidade" id="quantidade" type="number" value={quantidade} onChange={e => setQuantidade(e.target.value)} required readOnly={!canEdit} />
              <Input label="OS Empenhada" id="os" value={os} onChange={e => setOs(e.target.value)} placeholder="Opcional" readOnly={!canEdit} />
            </div>
          </div>

          <div className="pt-6 border-t border-zinc-100 flex justify-end">
            <Button type="submit" disabled={isSubmitting || !materialId || !canEdit} className={cn(
              "px-10 py-3.5 rounded-2xl",
              tipoMov === 'Entrada' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
            )}>
              {!canEdit ? 'Somente Leitura' : isSubmitting ? 'Processando...' : `Confirmar ${tipoMov}`}
            </Button>
          </div>
        </form>

        <div className="bg-white p-8 rounded-3xl border border-zinc-200 h-fit">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-6">Dados do Material</h3>
          {selectedMaterial ? (
            <div className="space-y-5">
              <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-100">
                <p className="text-xs font-bold text-zinc-400 uppercase">Nome Técnico</p>
                <p className="font-mono font-bold text-lg break-all">{selectedMaterial.nome}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <DataPoint label="Largura" value={`${selectedMaterial.largura}mm`} />
                <DataPoint label="Comprimento" value={`${selectedMaterial.comprimento}mm`} />
                <DataPoint label="Espessura" value={`${selectedMaterial.espessura}mm`} />
                <DataPoint label="Gramatura" value={`${selectedMaterial.gramatura}g/m²`} />
                <DataPoint label="Pedido Mínimo" value={`${selectedMaterial.pedidoMinimo}`} />
              </div>
              <div className="pt-4 border-t border-zinc-100">
                <DataPoint label="Tipo" value={selectedMaterial.tipo} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center text-zinc-400">
              <Search className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm italic">Selecione um material para ver os detalhes.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DataPoint({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-tighter">{label}</p>
      <p className="font-semibold text-zinc-900">{value}</p>
    </div>
  );
}

function Dashboard({ materiais, movimentacoes, isAdmin }: { materiais: Material[]; movimentacoes: Movimentacao[]; isAdmin: boolean }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; nome: string } | null>(null);

  const stats = useMemo(() => {
    return materiais.map(m => {
      const materialMovs = movimentacoes.filter(mov => mov.materialId === m.id);
      const entradas = materialMovs.filter(mov => mov.tipoMovimentacao === 'Entrada').reduce((acc, curr) => acc + curr.quantidade, 0);
      const saidas = materialMovs.filter(mov => mov.tipoMovimentacao === 'Saída').reduce((acc, curr) => acc + curr.quantidade, 0);
      const estoqueAtual = entradas - saidas;
      const isLowStock = estoqueAtual <= m.estoqueMinimo;

      return {
        ...m,
        entradas,
        saidas,
        estoqueAtual,
        isLowStock
      };
    });
  }, [materiais, movimentacoes]);

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'materiais', id));
      toast.success('Material excluído com sucesso');
    } catch (error) {
      console.error("Erro ao excluir material:", error);
      handleFirestoreError(error, OperationType.DELETE, `materiais/${id}`);
      toast.error('Erro ao excluir material');
    } finally {
      setConfirmDelete(null);
    }
  };

  const filteredStats = useMemo(() => {
    return stats.filter(s => s.nome.toLowerCase().includes(searchTerm.toLowerCase()) || s.tipo.toLowerCase().includes(searchTerm.toLowerCase()));
  }, [stats, searchTerm]);

  const totalItems = stats.length;
  const lowStockCount = stats.filter(s => s.isLowStock).length;

  return (
    <div className="space-y-8">
      <ConfirmModal 
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && handleDelete(confirmDelete.id)}
        title="Excluir Material"
        message={`Tem certeza que deseja excluir o material "${confirmDelete?.nome}"? Esta ação não pode ser desfeita.`}
      />
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Relatório de Estoque</h2>
          <p className="text-zinc-500 mt-1">Visão geral do inventário e alertas de reposição.</p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <input 
            type="text" 
            placeholder="Buscar material..." 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand/10 focus:border-brand transition-all"
          />
        </div>
      </header>


      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard label="Total de Materiais" value={totalItems} icon={<Package className="w-5 h-5" />} />
        <StatCard 
          label="Alertas de Estoque" 
          value={lowStockCount} 
          icon={<AlertTriangle className="w-5 h-5" />} 
          variant={lowStockCount > 0 ? 'danger' : 'success'}
        />
        <StatCard label="Movimentações (Total)" value={movimentacoes.length} icon={<History className="w-5 h-5" />} />
      </div>

      <div className="bg-white rounded-3xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50 border-bottom border-zinc-100">
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Material</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Tipo</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-right">Entradas</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-right">Saídas</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-right">Estoque Atual</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">Status</th>
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-zinc-400 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredStats.map(s => (
                <tr key={s.id} className={cn("hover:bg-zinc-50/50 transition-colors", s.isLowStock && "bg-red-50/30")}>
                  <td className="px-6 py-4">
                    <p className="font-mono font-bold text-sm">{s.nome}</p>
                    <p className="text-xs text-zinc-400">Estoque Mín: {s.estoqueMinimo} | Pedido Mín: {s.pedidoMinimo}</p>
                  </td>
                  <td className="px-6 py-4 text-sm text-zinc-600">{s.tipo}</td>
                  <td className="px-6 py-4 text-sm font-medium text-right text-green-600">+{s.entradas}</td>
                  <td className="px-6 py-4 text-sm font-medium text-right text-red-600">-{s.saidas}</td>
                  <td className={cn(
                    "px-6 py-4 text-sm font-bold text-right",
                    s.isLowStock ? "text-red-600" : "text-zinc-900"
                  )}>
                    {s.estoqueAtual}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-center">
                      {s.isLowStock ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-700 text-[10px] font-bold uppercase tracking-tight">
                          <AlertTriangle className="w-3 h-3" />
                          Reposição
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-green-100 text-green-700 text-[10px] font-bold uppercase tracking-tight">
                          Ok
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-center">
                      {isAdmin && (
                        <button 
                          onClick={() => setConfirmDelete({ id: s.id, nome: s.nome })}
                          className="p-2 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                          title="Excluir Material"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredStats.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-zinc-400 italic">
                    Nenhum material encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon, variant = 'default' }: { label: string; value: number | string; icon: React.ReactNode; variant?: 'default' | 'success' | 'danger' }) {
  const variants = {
    default: 'bg-white border-zinc-200 text-zinc-900',
    success: 'bg-green-50 border-green-100 text-green-900',
    danger: 'bg-red-50 border-red-100 text-red-900'
  };

  return (
    <div className={cn('p-6 rounded-3xl border shadow-sm flex items-center gap-5', variants[variant])}>
      <div className={cn(
        'w-12 h-12 rounded-2xl flex items-center justify-center',
        variant === 'default' ? 'bg-zinc-100 text-zinc-500' : 
        variant === 'success' ? 'bg-green-200/50 text-green-600' : 'bg-red-200/50 text-red-600'
      )}>
        {icon}
      </div>
      <div>
        <p className="text-xs font-bold uppercase tracking-widest opacity-60">{label}</p>
        <p className="text-3xl font-bold tracking-tight mt-0.5">{value}</p>
      </div>
    </div>
  );
}
