"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import ImageCropModal from "@/components/ImageCropModal";
import { collection, onSnapshot, doc, setDoc, updateDoc, deleteDoc, query, orderBy, getDocs, where, writeBatch } from "firebase/firestore";
import { db, storage } from "@/lib/firebase";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { useAuth } from "../../providers";
import {
  Plus, Edit2, Trash2, Clock, Check, X, Loader2, AlertCircle, Sparkles,
  ToggleLeft, ToggleRight, Upload, Briefcase, Building2, User,
  ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
} from "lucide-react";
import { useAppModal } from "@/components/ModalProvider";
import { validateImageFile, buildVersionedImageUrl } from "../../../lib/themeUtils";
import { ADDON_DURATION_LABEL, sanitizeAddonIds } from "@/lib/serviceAddons";
import { hasFeature } from "@/lib/accountFeatures";
import { DEFAULT_UNIT, QTY_DEFAULT_MAX, QTY_LIMIT, sanitizeMaxQuantity, sanitizeUnitName } from "@/lib/serviceExtras";

interface Service {
  id: string;
  professionalId: string;
  nome: string;
  descricaoCurta: string;
  duracaoEstimada: string;
  ativo: boolean;
  preco?: number | null;
  exibirPreco?: boolean;
  ordem?: number | null;
  createdAt: any;
  updatedAt: any;
  imagemUrl?: string | null;
  imagemStoragePath?: string | null;
  imagemAlt?: string | null;
  imagemUpdatedAt?: number | null;
  adicional?: boolean;
  adicionaisIds?: string[] | null;
  cobrarPorQuantidade?: boolean;
  unidadeQuantidade?: string | null;
  quantidadeMax?: number | null;
  pedirFotoArte?: boolean;
  // runtime only — which professional's subcollection this belongs to
  _profId?: string;
  _profNome?: string;
}

interface TeamMemberOption {
  id: string;
  nome: string;
  especialidade?: string;
}

export default function ServicesPage() {
  const { user } = useAuth();
  const { showConfirmationModal } = useAppModal();

  const [services, setServices] = useState<Service[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"add" | "edit">("add");
  const [editingId, setEditingId] = useState("");
  const [editingProfId, setEditingProfId] = useState(""); // whose subcollection the edit/delete targets

  // "Para quem é este serviço" — owner uid = establishment, member uid = member
  const [targetProfId, setTargetProfId] = useState("");

  // Form fields
  const [nome, setNome] = useState("");
  const [descricaoCurta, setDescricaoCurta] = useState("");
  const [duracaoEstimada, setDuracaoEstimada] = useState("30 min");
  const [duracaoOption, setDuracaoOption] = useState("30");
  const [duracaoCustomMin, setDuracaoCustomMin] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [preco, setPreco] = useState<string>("");
  const [exibirPreco, setExibirPreco] = useState(true);
  // Adicional: não aparece na lista principal; é oferecido na janela de adicionais do serviço principal
  const [adicional, setAdicional] = useState(false);
  const [adicionaisIds, setAdicionaisIds] = useState<string[]>([]);
  // Cobrar por quantidade (ex.: R$ 15 por unha) e pedir foto da arte: novidades da Natália (lib/accountFeatures)
  const [cobrarPorQuantidade, setCobrarPorQuantidade] = useState(false);
  const [unidadeQuantidade, setUnidadeQuantidade] = useState(DEFAULT_UNIT);
  const [quantidadeMax, setQuantidadeMax] = useState(String(QTY_DEFAULT_MAX));
  const [pedirFotoArte, setPedirFotoArte] = useState(false);
  const qtyFeature = hasFeature(user?.uid, "quantidadePorServico");
  const artFeature = hasFeature(user?.uid, "fotoArte");
  const extrasPayload = () => ({
    ...(qtyFeature ? {
      cobrarPorQuantidade,
      unidadeQuantidade: sanitizeUnitName(unidadeQuantidade),
      quantidadeMax: sanitizeMaxQuantity(quantidadeMax),
    } : {}),
    ...(artFeature ? { pedirFotoArte } : {}),
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [existingImageUrl, setExistingImageUrl] = useState("");
  const [existingImageStoragePath, setExistingImageStoragePath] = useState("");
  const [removeImageMarked, setRemoveImageMarked] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState<string | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  const [formLoading, setFormLoading] = useState(false);
  const [error, setError] = useState("");

  const handleImageFileSelected = (file: File) => {
    const res = validateImageFile(file, 2);
    if (!res.valid) { alert(res.error); return; }
    const objectUrl = URL.createObjectURL(file);
    setCropSrc(objectUrl);
  };

  const handleServiceCropConfirm = (blob: Blob, dataUrl: string) => {
    setCropSrc(prev => { if (prev) URL.revokeObjectURL(prev); return null; });
    const croppedFile = new File([blob], "service-image.jpg", { type: "image/jpeg" });
    setImageFile(croppedFile);
    setImagePreview(dataUrl);
    setRemoveImageMarked(false);
  };

  const hasTeam = teamMembers.length > 0;

  // ── Load team members ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    const fetchTeam = async () => {
      try {
        const q = query(
          collection(db, "professionals"),
          where("parentProfessionalId", "==", user.uid),
          where("role", "==", "team_member"),
          where("professionalStatus", "==", "active"),
        );
        const snap = await getDocs(q);
        setTeamMembers(snap.docs.map((d) => ({
          id: d.id,
          nome: d.data().nome ?? "",
          especialidade: d.data().teamConfig?.especialidade ?? d.data().especialidade ?? "",
        })));
      } catch {
        // No team / error — treat as solo
      }
    };
    fetchTeam();
  }, [user]);

  // ── Load services (owner + all members) ───────────────────────────────────
  const loadAllServices = useCallback(async () => {
    if (!user) return;

    const allProfs: TeamMemberOption[] = [
      { id: user.uid, nome: "Estabelecimento" },
      ...teamMembers,
    ];

    const allServices: Service[] = [];

    for (const prof of allProfs) {
      try {
        const snap = await getDocs(
          query(collection(db, "professionals", prof.id, "services"), orderBy("nome", "asc"))
        );
        const profServices: Service[] = [];
        snap.forEach((d) => {
          profServices.push({
            id: d.id,
            _profId: prof.id,
            _profNome: prof.nome,
            ...d.data(),
          } as Service);
        });
        // Ordem escolhida pelo profissional; sem ordem (cadastros antigos) vêm antes, em ordem alfabética
        profServices.sort((a, b) => (a.ordem ?? -1) - (b.ordem ?? -1));
        allServices.push(...profServices);
      } catch {
        // skip if subcollection missing
      }
    }

    setServices(allServices);
    setLoading(false);
  }, [user, teamMembers]);

  useEffect(() => {
    if (user) loadAllServices();
  }, [loadAllServices, user]);

  // ── Modal helpers ──────────────────────────────────────────────────────────
  // helpers for duration select
  const DURATION_PRESETS = [
    { value: "15",     label: "15 min" },
    { value: "30",     label: "30 min" },
    { value: "45",     label: "45 min" },
    { value: "60",     label: "1h" },
    { value: "90",     label: "1h 30min" },
    { value: "120",    label: "2h" },
    { value: "150",    label: "2h 30min" },
    { value: "180",    label: "3h" },
    { value: "240",    label: "4h" },
    { value: "300",    label: "5h" },
    { value: "custom", label: "Personalizado..." },
  ];

  const applyDuracaoOption = (option: string, customMin: string) => {
    if (option === "custom") {
      const m = parseInt(customMin, 10);
      if (!isNaN(m) && m > 0) {
        const h = Math.floor(m / 60);
        const rem = m % 60;
        setDuracaoEstimada(h > 0 ? (rem > 0 ? `${h}h ${rem}min` : `${h}h`) : `${rem} min`);
      }
    } else {
      const m = parseInt(option, 10);
      const h = Math.floor(m / 60);
      const rem = m % 60;
      setDuracaoEstimada(h > 0 ? (rem > 0 ? `${h}h ${rem}min` : `${h}h`) : `${rem} min`);
    }
  };

  const parseDuracaoToOption = (dur: string): { option: string; customMin: string } => {
    const lower = dur.toLowerCase().trim();
    let totalMin = 0;
    const hMatch = lower.match(/(\d+)\s*h/);
    const mMatch = lower.match(/(\d+)\s*min/);
    if (hMatch) totalMin += parseInt(hMatch[1], 10) * 60;
    if (mMatch) totalMin += parseInt(mMatch[1], 10);
    if (!hMatch && !mMatch) { const n = parseInt(lower.replace(/\D/g, ""), 10); if (!isNaN(n)) totalMin = n; }
    const preset = DURATION_PRESETS.find(p => p.value !== "custom" && parseInt(p.value, 10) === totalMin);
    return preset ? { option: preset.value, customMin: "" } : { option: "custom", customMin: String(totalMin) };
  };

  const formatPrecoInput = (raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (!digits) return "";
    const num = parseInt(digits, 10) / 100;
    return num.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const resetForm = () => {
    setNome(""); setDescricaoCurta(""); setDuracaoEstimada("30 min");
    setDuracaoOption("30"); setDuracaoCustomMin("");
    setAtivo(true);
    setPreco(""); setExibirPreco(true); setAdicional(false); setAdicionaisIds([]);
    setCobrarPorQuantidade(false); setUnidadeQuantidade(DEFAULT_UNIT); setQuantidadeMax(String(QTY_DEFAULT_MAX)); setPedirFotoArte(false); setImageFile(null); setImagePreview(""); setImageAlt("");
    setExistingImageUrl(""); setExistingImageStoragePath(""); setRemoveImageMarked(false);
    setError("");
  };

  const openAddModal = () => {
    setModalMode("add");
    setEditingId("");
    setEditingProfId("");
    setTargetProfId(user?.uid ?? "");
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (service: Service) => {
    setModalMode("edit");
    setEditingId(service.id);
    setEditingProfId(service._profId ?? user?.uid ?? "");
    setTargetProfId(service._profId ?? user?.uid ?? "");
    setNome(service.nome);
    setDescricaoCurta(service.descricaoCurta);
    setDuracaoEstimada(service.duracaoEstimada);
    const parsed = parseDuracaoToOption(service.duracaoEstimada);
    setDuracaoOption(parsed.option);
    setDuracaoCustomMin(parsed.customMin);
    setAtivo(service.ativo);
    setPreco(service.preco != null ? formatPrecoInput(String(Math.round(service.preco * 100))) : "");
    setExibirPreco(service.exibirPreco ?? true);
    setAdicional(service.adicional === true);
    setAdicionaisIds(service.adicionaisIds ?? []);
    setCobrarPorQuantidade(service.cobrarPorQuantidade === true);
    setUnidadeQuantidade(service.unidadeQuantidade || DEFAULT_UNIT);
    setQuantidadeMax(String(service.quantidadeMax ?? QTY_DEFAULT_MAX));
    setPedirFotoArte(service.pedirFotoArte === true);
    setImageFile(null);
    setImagePreview(service.imagemUrl ? buildVersionedImageUrl(service.imagemUrl, service.imagemUpdatedAt) : "");
    setImageAlt(service.imagemAlt || "");
    setExistingImageUrl(service.imagemUrl || "");
    setExistingImageStoragePath(service.imagemStoragePath || "");
    setRemoveImageMarked(false);
    setError("");
    setIsModalOpen(true);
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError("");
    setFormLoading(true);

    if (!nome.trim()) {
      setError("Por favor, preencha o nome do serviço.");
      setFormLoading(false);
      return;
    }

    const profId = modalMode === "add" ? (targetProfId || user.uid) : editingProfId;
    // "Estabelecimento" com equipe = todos os profissionais
    const isEstabelecimento = modalMode === "add" && profId === user.uid && hasTeam;
    const targetProfIds = isEstabelecimento
      ? [user.uid, ...teamMembers.map((m) => m.id)]
      : [profId];

    try {
      let serviceId = editingId;

      if (modalMode === "add") {
        // Gera o ID uma vez; todas as cópias compartilham o mesmo ID
        const tempRef = doc(collection(db, "professionals", profId, "services"));
        serviceId = tempRef.id;
        const precoNum = preco.trim() !== "" ? parseFloat(preco.replace(/\./g, "").replace(",", ".")) : null;

        for (const pid of targetProfIds) {
          const newDocRef = doc(db, "professionals", pid, "services", serviceId);
          await setDoc(newDocRef, {
            id: serviceId,
            professionalId: pid,
            nome: nome.trim(),
            descricaoCurta: descricaoCurta.trim(),
            duracaoEstimada: adicional ? ADDON_DURATION_LABEL : duracaoEstimada.trim(),
            ativo,
            preco: precoNum,
            exibirPreco,
            adicional,
            adicionaisIds: adicional ? [] : sanitizeAddonIds(adicionaisIds, serviceId),
            ...extrasPayload(),
            ordem: Date.now(),
            createdAt: new Date(),
            updatedAt: new Date(),
            imagemUrl: null,
            imagemStoragePath: null,
            imagemAlt: null,
            imagemUpdatedAt: null,
            ...(isEstabelecimento ? { isEstabelecimento: true } : {}),
          });
        }
      } else {
        const precoNum = preco.trim() !== "" ? parseFloat(preco.replace(/\./g, "").replace(",", ".")) : null;
        await updateDoc(doc(db, "professionals", profId, "services", serviceId), {
          nome: nome.trim(), descricaoCurta: descricaoCurta.trim(),
          duracaoEstimada: adicional ? ADDON_DURATION_LABEL : duracaoEstimada.trim(), ativo, preco: precoNum, exibirPreco,
          adicional,
          adicionaisIds: adicional ? [] : sanitizeAddonIds(adicionaisIds, serviceId),
          ...extrasPayload(),
          updatedAt: new Date(),
        });
      }

      // Imagem: upload uma vez no owner (profId), propaga URL para todas as cópias
      const primaryDocRef = doc(db, "professionals", profId, "services", serviceId);

      if (removeImageMarked && existingImageStoragePath) {
        try { await deleteObject(ref(storage, existingImageStoragePath)); } catch {}
        for (const pid of targetProfIds) {
          await updateDoc(doc(db, "professionals", pid, "services", serviceId), { imagemUrl: null, imagemStoragePath: null, imagemAlt: null, imagemUpdatedAt: Date.now() });
        }
      }

      if (imageFile) {
        const storagePath = `services/${profId}/${serviceId}/cover`;
        const fileRef = ref(storage, storagePath);
        await uploadBytes(fileRef, imageFile);
        const downloadUrl = await getDownloadURL(fileRef);
        const imgPayload = { imagemUrl: downloadUrl, imagemStoragePath: storagePath, imagemAlt: imageAlt.trim() || nome.trim(), imagemUpdatedAt: Date.now() };
        for (const pid of targetProfIds) {
          await updateDoc(doc(db, "professionals", pid, "services", serviceId), imgPayload);
        }
      } else if (!removeImageMarked && modalMode === "edit" && existingImageUrl) {
        await updateDoc(primaryDocRef, { imagemAlt: imageAlt.trim() || nome.trim(), updatedAt: new Date() });
      }

      setIsModalOpen(false);
      loadAllServices();
    } catch (err: any) {
      setError("Erro ao salvar serviço: " + err.message);
    } finally {
      setFormLoading(false);
    }
  };

  // ── Reordenar ──────────────────────────────────────────────────────────────
  const [reordering, setReordering] = useState(false);

  const handleMoveService = async (service: Service, direction: -1 | 1) => {
    if (!user || reordering) return;
    const profId = service._profId ?? user.uid;
    const group = services.filter((s) => (s._profId ?? user.uid) === profId);
    const from = group.findIndex((s) => s.id === service.id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= group.length) return;

    const reordered = [...group];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    const withOrdem = reordered.map((s, i) => ({ ...s, ordem: i }));

    // Atualização otimista: troca o grupo do profissional mantendo a posição dos demais
    const previous = services;
    let k = 0;
    setServices(services.map((s) => ((s._profId ?? user.uid) === profId ? withOrdem[k++] : s)));

    setReordering(true);
    try {
      const batch = writeBatch(db);
      withOrdem.forEach((s) => {
        batch.update(doc(db, "professionals", profId, "services", s.id), { ordem: s.ordem });
      });
      await batch.commit();
    } catch (err) {
      console.error("Erro ao reordenar serviços:", err);
      setServices(previous);
      setError("Não foi possível salvar a nova ordem. Tente novamente.");
    } finally {
      setReordering(false);
    }
  };

  // ── Toggle / Delete ────────────────────────────────────────────────────────
  const handleToggleAtivo = async (service: Service) => {
    if (!user) return;
    const profId = service._profId ?? user.uid;
    try {
      await updateDoc(doc(db, "professionals", profId, "services", service.id), {
        ativo: !service.ativo, updatedAt: new Date(),
      });
      loadAllServices();
    } catch (err) { console.error(err); }
  };

  const handleDelete = (service: Service) => {
    if (!user) return;
    showConfirmationModal({
      title: "Excluir serviço",
      description: `Deseja excluir "${service.nome}"? Esta ação não pode ser desfeita.`,
      confirmLabel: "Excluir",
      cancelLabel: "Cancelar",
      variant: "danger",
      onConfirm: async () => {
        const profId = service._profId ?? user.uid;
        setDeleteLoading(service.id);
        try {
          if (service.imagemStoragePath) {
            try { await deleteObject(ref(storage, service.imagemStoragePath)); } catch {}
          }
          await deleteDoc(doc(db, "professionals", profId, "services", service.id));
          loadAllServices();
        } catch (err: any) {
          console.error("Erro ao excluir serviço:", err);
        } finally {
          setDeleteLoading(null);
        }
      },
    });
  };

  // ── Label helpers ──────────────────────────────────────────────────────────
  const ownerLabel = "Estabelecimento";
  const getProfLabel = (id: string) => {
    if (id === user?.uid) return ownerLabel;
    return teamMembers.find((m) => m.id === id)?.nome ?? "Membro";
  };

  const isOwner = (id: string) => id === user?.uid;

  return (
    <>
    {cropSrc && (
      <ImageCropModal
        src={cropSrc}
        aspect={16 / 9}
        title="Ajustar imagem do serviço"
        onConfirm={handleServiceCropConfirm}
        onClose={() => { URL.revokeObjectURL(cropSrc); setCropSrc(null); }}
      />
    )}
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Serviços</h1>
          <p className="text-sm text-slate-400">
            {hasTeam
              ? "Gerencie os serviços do estabelecimento e de cada profissional da equipe."
              : "Cadastre e edite os serviços que oferece. Use as setas de cada card para escolher a ordem em que aparecem para os clientes."}
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-indigo-500/20 active:scale-[0.98] self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Cadastrar Serviço</span>
        </button>
      </div>

      {/* Services List */}
      {loading ? (
        <div className="flex flex-col justify-center items-center py-16">
          <Loader2 className="h-8 w-8 text-indigo-500 animate-spin" />
          <p className="mt-4 text-slate-400 font-medium">Buscando serviços...</p>
        </div>
      ) : services.length === 0 ? (
        <div className="flex flex-col justify-center items-center py-20 text-center border-2 border-dashed border-slate-800 rounded-2xl bg-slate-900/10">
          <div className="p-4 bg-slate-900 rounded-full text-slate-600 mb-4">
            <Sparkles className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-300">Nenhum serviço cadastrado</h3>
          <p className="text-slate-500 text-sm mt-1 max-w-sm">
            Clique no botão acima para cadastrar o primeiro serviço.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {services.map((service) => (
            <div
              key={`${service._profId}-${service.id}`}
              className={`bg-slate-900/50 border rounded-2xl p-5 flex flex-col justify-between transition-all duration-300 relative overflow-hidden group ${service.ativo ? "border-slate-800 hover:border-slate-700/80 shadow-md" : "border-slate-900/80 opacity-60"}`}
            >
              {/* Owner badge — only shown when team exists */}
              {hasTeam && service._profId && (
                <div className={`absolute top-3 left-3 flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg border ${isOwner(service._profId) ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400" : "bg-amber-500/10 border-amber-500/20 text-amber-400"}`}>
                  {isOwner(service._profId) ? <Building2 className="h-3 w-3" /> : <User className="h-3 w-3" />}
                  <span>{getProfLabel(service._profId)}</span>
                </div>
              )}

              {/* Cover Image */}
              <div className={`relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-850 mb-4 shrink-0 ${hasTeam ? "mt-6" : ""}`}>
                {service.imagemUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={buildVersionedImageUrl(service.imagemUrl, service.imagemUpdatedAt)} alt={service.imagemAlt || service.nome} className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105" />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center text-slate-650 bg-slate-900/40">
                    <Briefcase className="h-8 w-8 text-slate-600 opacity-40 mb-1" />
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Sem imagem</span>
                  </div>
                )}
              </div>

              {/* Card info */}
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <h3 className="font-bold text-lg text-slate-100 group-hover:text-indigo-400 transition-colors truncate">{service.nome}</h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(() => {
                      const group = services.filter((s) => (s._profId ?? user?.uid) === (service._profId ?? user?.uid));
                      const idx = group.findIndex((s) => s.id === service.id);
                      const btn = "p-1 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed";
                      return (
                        <>
                          <button type="button" disabled={idx <= 0 || reordering} onClick={() => handleMoveService(service, -1)} className={btn} title="Mover para antes" aria-label="Mover para antes">
                            <ChevronUp className="h-4 w-4 md:hidden" /><ChevronLeft className="h-4 w-4 hidden md:block" />
                          </button>
                          <button type="button" disabled={idx === group.length - 1 || reordering} onClick={() => handleMoveService(service, 1)} className={btn} title="Mover para depois" aria-label="Mover para depois">
                            <ChevronDown className="h-4 w-4 md:hidden" /><ChevronRight className="h-4 w-4 hidden md:block" />
                          </button>
                        </>
                      );
                    })()}
                  </div>
                  <button onClick={() => handleToggleAtivo(service)} className="text-slate-400 hover:text-white transition-colors shrink-0" title={service.ativo ? "Desativar" : "Ativar"}>
                    {service.ativo ? <ToggleRight className="h-6 w-6 text-emerald-500" /> : <ToggleLeft className="h-6 w-6 text-slate-600" />}
                  </button>
                </div>
                {(qtyFeature && service.cobrarPorQuantidade || artFeature && service.pedirFotoArte) && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {qtyFeature && service.cobrarPorQuantidade && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">Por {sanitizeUnitName(service.unidadeQuantidade)}</span>
                    )}
                    {artFeature && service.pedirFotoArte && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-300">Pede foto da arte</span>
                    )}
                  </div>
                )}
                {(service.adicional || (service.adicionaisIds?.length ?? 0) > 0) && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {service.adicional ? (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-pink-500/30 bg-pink-500/10 text-pink-300">Adicional</span>
                    ) : (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-indigo-500/30 bg-indigo-500/10 text-indigo-300">
                        {service.adicionaisIds!.length} {service.adicionaisIds!.length > 1 ? "adicionais oferecidos" : "adicional oferecido"}
                      </span>
                    )}
                  </div>
                )}
                <p className="text-sm text-slate-400 line-clamp-3 mb-4 min-h-[60px]">{service.descricaoCurta || "Sem descrição cadastrada."}</p>
              </div>

              {/* Bottom actions */}
              <div className="flex items-center justify-between border-t border-slate-800/80 pt-4 mt-2">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-850">
                    <Clock className="h-3.5 w-3.5 text-indigo-400" />
                    <span>{service.adicional ? "Sem tempo extra" : service.duracaoEstimada}</span>
                  </div>
                  {service.preco != null && (
                    <div className="flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-1.5 rounded-lg border border-emerald-500/20">
                      {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(service.preco)}
                      {!service.exibirPreco && <span className="text-slate-500 font-normal">(oculto)</span>}
                    </div>
                  )}
                </div>
                <div className="flex gap-1">
                  <button onClick={() => openEditModal(service)} className="p-2 hover:bg-slate-800 text-slate-400 hover:text-indigo-400 rounded-lg border border-slate-850 hover:border-indigo-500/20 transition-all" title="Editar">
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => handleDelete(service)} disabled={deleteLoading === service.id} className="p-2 hover:bg-red-500/10 text-slate-400 hover:text-red-400 rounded-lg border border-slate-850 hover:border-red-500/20 transition-all disabled:opacity-50" title="Excluir">
                    {deleteLoading === service.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-y-auto max-h-[90vh]">
            <button onClick={() => setIsModalOpen(false)} className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all">
              <X className="h-5 w-5" />
            </button>

            <h2 className="text-xl font-bold text-white mb-6">
              {modalMode === "add" ? "Novo Serviço" : "Editar Serviço"}
            </h2>

            {error && (
              <div className="mb-4 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex gap-3 items-center">
                <AlertCircle className="h-5 w-5 shrink-0" />
                <p className="font-medium">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">

              {/* ── Seletor de profissional (só quando há equipe E é novo serviço) ── */}
              {hasTeam && modalMode === "add" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Para quem é este serviço? *</label>
                  <div className="grid gap-2">
                    {/* Estabelecimento */}
                    <button
                      type="button"
                      onClick={() => setTargetProfId(user!.uid)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${targetProfId === user?.uid ? "border-indigo-500 bg-indigo-500/10" : "border-slate-800 hover:border-slate-700"}`}
                    >
                      <Building2 className={`h-5 w-5 shrink-0 ${targetProfId === user?.uid ? "text-indigo-400" : "text-slate-500"}`} />
                      <div>
                        <p className={`text-sm font-bold ${targetProfId === user?.uid ? "text-indigo-300" : "text-slate-300"}`}>Estabelecimento</p>
                        <p className="text-xs text-slate-500">Serviço geral do negócio</p>
                      </div>
                      {targetProfId === user?.uid && <Check className="h-4 w-4 text-indigo-400 ml-auto shrink-0" />}
                    </button>

                    {/* Members */}
                    {teamMembers.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTargetProfId(m.id)}
                        className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${targetProfId === m.id ? "border-amber-500 bg-amber-500/10" : "border-slate-800 hover:border-slate-700"}`}
                      >
                        <User className={`h-5 w-5 shrink-0 ${targetProfId === m.id ? "text-amber-400" : "text-slate-500"}`} />
                        <div>
                          <p className={`text-sm font-bold ${targetProfId === m.id ? "text-amber-300" : "text-slate-300"}`}>{m.nome}</p>
                          {m.especialidade && <p className="text-xs text-slate-500">{m.especialidade}</p>}
                        </div>
                        {targetProfId === m.id && <Check className="h-4 w-4 text-amber-400 ml-auto shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Nome */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Nome do Serviço *</label>
                  <span className={`text-[10px] font-mono ${nome.length > 70 ? "text-red-400" : "text-slate-600"}`}>{nome.length}/80</span>
                </div>
                <input type="text" required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Corte Degradê, Manicure, Consultoria"
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800/80 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-slate-100 text-sm transition-all" />
              </div>

              {/* Descrição */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Descrição Curta</label>
                  <span className={`text-[10px] font-mono ${descricaoCurta.length > 220 ? "text-red-400" : "text-slate-600"}`}>{descricaoCurta.length}/250</span>
                </div>
                <textarea value={descricaoCurta} maxLength={250} onChange={(e) => setDescricaoCurta(e.target.value)} placeholder="Explique o que está incluído..." rows={3}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800/80 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-slate-100 text-sm transition-all resize-none" />
              </div>

              {/* Duração (adicional não ocupa tempo na agenda) */}
              {adicional ? (
                <div className="flex items-center gap-2 px-4 py-3 bg-pink-500/5 border border-pink-500/20 rounded-xl text-xs text-pink-200">
                  <Clock className="h-4 w-4 shrink-0 text-pink-300" />
                  <span>Adicional não consome tempo: a duração do agendamento é a do serviço principal.</span>
                </div>
              ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Duração Estimada *</label>
                <select
                  value={duracaoOption}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDuracaoOption(v);
                    if (v !== "custom") { setDuracaoCustomMin(""); applyDuracaoOption(v, ""); }
                  }}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800/80 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-slate-100 text-sm transition-all"
                >
                  {DURATION_PRESETS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
                {duracaoOption === "custom" && (
                  <div className="flex gap-2 items-center mt-2">
                    <input
                      type="number" min={5} max={600} step={5}
                      placeholder="Minutos (ex: 110)"
                      value={duracaoCustomMin}
                      onChange={(e) => {
                        setDuracaoCustomMin(e.target.value);
                        applyDuracaoOption("custom", e.target.value);
                      }}
                      className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                    />
                    <span className="text-xs text-slate-500 shrink-0">min {duracaoEstimada ? `→ ${duracaoEstimada}` : ""}</span>
                  </div>
                )}
                {duracaoOption !== "custom" && (
                  <p className="text-[10px] text-slate-500 mt-1">Salvo como: <span className="font-mono text-slate-400">{duracaoEstimada}</span></p>
                )}
              </div>
              )}

              {/* Preço */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Preço (Opcional)</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-emerald-500 text-sm font-bold pointer-events-none">R$</span>
                  <input
                    type="text" inputMode="numeric"
                    value={preco}
                    onChange={(e) => setPreco(formatPrecoInput(e.target.value))}
                    placeholder="0,00"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800/80 rounded-xl focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 text-emerald-300 text-sm font-semibold transition-all"
                  />
                </div>
              </div>

              {/* Exibir preço */}
              {preco.trim() !== "" && (
                <div className="flex items-center justify-between px-4 py-3 bg-slate-950/60 border border-slate-800/60 rounded-xl">
                  <div>
                    <p className="text-sm font-semibold text-slate-300">Exibir preço na página pública</p>
                    <p className="text-xs text-slate-500 mt-0.5">Mostra o valor para o cliente durante o agendamento</p>
                  </div>
                  <button type="button" onClick={() => setExibirPreco(!exibirPreco)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${exibirPreco ? "bg-indigo-600" : "bg-slate-600"}`}>
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${exibirPreco ? "translate-x-5" : "translate-x-0"}`} />
                  </button>
                </div>
              )}

              {/* Ativo */}
              <div className="flex items-center gap-3 pt-2">
                <input type="checkbox" id="ativo" checked={ativo} onChange={(e) => setAtivo(e.target.checked)}
                  className="h-4.5 w-4.5 rounded border-slate-800 bg-slate-950 text-indigo-600 focus:ring-indigo-500" />
                <label htmlFor="ativo" className="text-sm font-semibold text-slate-350 cursor-pointer">Disponível para agendamento (Ativo)</label>
              </div>

              {/* Cobrar por quantidade (novidade ligada só nas contas autorizadas: lib/accountFeatures) */}
              {qtyFeature && (
              <div className="space-y-3 border-t border-slate-800/60 pt-4">
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-950/60 border border-slate-800/60 rounded-xl">
                  <div>
                    <p className="text-sm font-semibold text-slate-300">Cobrar por quantidade</p>
                    <p className="text-xs text-slate-500 mt-0.5">Ex.: Reposição de unha quebrada, R$ 15 por unha. A cliente escolhe quantas e o valor é multiplicado.</p>
                  </div>
                  <button type="button" role="switch" aria-checked={cobrarPorQuantidade} aria-label="Cobrar por quantidade" onClick={() => setCobrarPorQuantidade(!cobrarPorQuantidade)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${cobrarPorQuantidade ? "bg-pink-600" : "bg-slate-600"}`}>
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${cobrarPorQuantidade ? "translate-x-5" : "translate-x-0"}`} />
                  </button>
                </div>
                {cobrarPorQuantidade && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Cobrado por</label>
                      <input type="text" maxLength={20} value={unidadeQuantidade} onChange={(e) => setUnidadeQuantidade(e.target.value)} placeholder="unha"
                        className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800/80 rounded-xl focus:outline-none focus:border-pink-500 text-slate-100 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Máximo</label>
                      <input type="number" min={1} max={QTY_LIMIT} value={quantidadeMax} onChange={(e) => setQuantidadeMax(e.target.value)}
                        className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800/80 rounded-xl focus:outline-none focus:border-pink-500 text-slate-100 text-sm" />
                    </div>
                    <p className="col-span-2 text-[10px] text-slate-500 px-1">O preço acima é o valor de cada {sanitizeUnitName(unidadeQuantidade)}.</p>
                  </div>
                )}
              </div>
              )}

              {/* Pedir foto da arte (novidade ligada só nas contas autorizadas: lib/accountFeatures) */}
              {artFeature && (
              <div className="border-t border-slate-800/60 pt-4">
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-950/60 border border-slate-800/60 rounded-xl">
                  <div>
                    <p className="text-sm font-semibold text-slate-300">Pedir foto da arte</p>
                    <p className="text-xs text-slate-500 mt-0.5">Ao escolher este serviço, a cliente vê &quot;Arte Manual - Consulte as possibilidades. Envie uma foto da arte desejada.&quot; e pode enviar a foto. O link da foto vai na mensagem do WhatsApp.</p>
                  </div>
                  <button type="button" role="switch" aria-checked={pedirFotoArte} aria-label="Pedir foto da arte" onClick={() => setPedirFotoArte(!pedirFotoArte)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${pedirFotoArte ? "bg-pink-600" : "bg-slate-600"}`}>
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${pedirFotoArte ? "translate-x-5" : "translate-x-0"}`} />
                  </button>
                </div>
              </div>
              )}

              {/* Adicionais (novidade ligada só nas contas autorizadas: lib/accountFeatures) */}
              {hasFeature(user?.uid, "servicosAdicionais") && (
              <div className="space-y-3 border-t border-slate-800/60 pt-4">
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-950/60 border border-slate-800/60 rounded-xl">
                  <div>
                    <p className="text-sm font-semibold text-slate-300">É um serviço adicional</p>
                    <p className="text-xs text-slate-500 mt-0.5">Ex.: Francesinha, Pó cromado. Não aparece na lista principal e não consome tempo: a cliente vê numa janela ao escolher o serviço principal.</p>
                  </div>
                  <button type="button" role="switch" aria-checked={adicional} aria-label="É um serviço adicional" onClick={() => setAdicional(!adicional)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${adicional ? "bg-pink-600" : "bg-slate-600"}`}>
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${adicional ? "translate-x-5" : "translate-x-0"}`} />
                  </button>
                </div>

                {!adicional && (() => {
                  const ownerId = modalMode === "add" ? (targetProfId || user?.uid) : editingProfId;
                  const options = services.filter((s) => s.adicional && (s._profId ?? user?.uid) === ownerId && s.id !== editingId);
                  return (
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Adicionais oferecidos com este serviço</label>
                      {options.length === 0 ? (
                        <p className="text-xs text-slate-500 px-1">Nenhum adicional cadastrado ainda. Cadastre um serviço marcando &quot;É um serviço adicional&quot; e depois volte aqui para ligar.</p>
                      ) : (
                        <div className="grid gap-2">
                          {options.map((a) => {
                            const on = adicionaisIds.includes(a.id);
                            return (
                              <button key={a.id} type="button" aria-pressed={on}
                                onClick={() => setAdicionaisIds((prev) => on ? prev.filter((id) => id !== a.id) : [...prev, a.id])}
                                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all ${on ? "border-pink-500 bg-pink-500/10" : "border-slate-800 hover:border-slate-700"}`}>
                                <span className={`h-4 w-4 shrink-0 rounded border flex items-center justify-center ${on ? "bg-pink-600 border-pink-600" : "border-slate-600"}`}>
                                  {on && <Check className="h-3 w-3 text-white" />}
                                </span>
                                <span className={`flex-1 text-sm ${a.ativo ? "text-slate-200" : "text-slate-500 line-through"}`}>{a.nome}</span>
                                {a.preco != null && (
                                  <span className="text-xs font-semibold text-emerald-400">+ {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(a.preco)}</span>
                                )}
                              </button>
                            );
                          })}
                          <p className="text-[10px] text-slate-500 px-1">Ao escolher este serviço, a cliente vê os marcados numa janela e pode incluir ou pular.</p>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
              )}

              {/* Imagem */}
              <div className="space-y-2 border-t border-slate-800/60 pt-4">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Imagem do Serviço (Opcional)</label>
                <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 text-[11px] leading-relaxed text-slate-400">
                  <p><span className="font-bold text-slate-300">Tamanho ideal: 1200 × 675 px</span> (horizontal, proporção 16:9). Imagens maiores na mesma proporção, como 1920 × 1080, também funcionam.</p>
                  <p className="mt-1">Deixe o assunto principal <span className="font-semibold text-slate-300">no centro</span>: no computador a foto aparece em formato quadrado e as laterais são cortadas.</p>
                </div>
                {imagePreview ? (
                  <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-slate-955 border border-slate-800 group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imagePreview} alt="Preview" className="h-full w-full object-cover object-center" />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-2 transition-all duration-200">
                      <label className="cursor-pointer px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold rounded-lg text-slate-200 transition-all flex items-center gap-1">
                        Alterar
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          handleImageFileSelected(file);
                        }} />
                      </label>
                      <button type="button" onClick={() => {
                        showConfirmationModal({
                          title: "Remover imagem",
                          description: "A imagem será removida ao salvar o serviço.",
                          confirmLabel: "Remover",
                          cancelLabel: "Cancelar",
                          variant: "warning",
                          onConfirm: () => { setImageFile(null); setImagePreview(""); setRemoveImageMarked(true); },
                        });
                      }} className="px-3 py-1.5 bg-red-600 hover:bg-red-500 border border-red-500/30 text-xs font-bold rounded-lg text-white transition-all">
                        Remover
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center aspect-[16/9] w-full border-2 border-dashed border-slate-800 rounded-xl bg-slate-950/20 cursor-pointer hover:border-slate-700 transition-all">
                    <div className="flex flex-col items-center text-center p-4">
                      <Upload className="h-7 w-7 text-slate-500 mb-1.5" />
                      <span className="text-xs font-bold text-slate-400">Selecionar Imagem</span>
                      <span className="text-[10px] text-slate-550 mt-1">Recomendado 1200 × 675 px · JPEG, PNG ou WEBP até 2MB</span>
                    </div>
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      handleImageFileSelected(file);
                    }} />
                  </label>
                )}
                {(imagePreview || imageFile) && (
                  <div className="mt-2">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Descrição alternativa (Acessibilidade)</label>
                    <input type="text" value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} placeholder="Descreva o procedimento"
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800/80 rounded-lg focus:outline-none focus:border-indigo-500 text-slate-100 text-xs transition-all" />
                  </div>
                )}
              </div>

              <div className="flex gap-3 mt-6">
                <button type="button" onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-semibold rounded-xl text-sm transition-all active:scale-[0.98]">
                  Cancelar
                </button>
                <button type="submit" disabled={formLoading}
                  className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-700/50 disabled:cursor-not-allowed text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-indigo-500/20 active:scale-[0.98] flex items-center justify-center gap-2">
                  {formLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : modalMode === "add" ? "Cadastrar" : "Salvar Alterações"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
