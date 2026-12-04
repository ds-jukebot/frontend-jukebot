"use client";

import { useEffect, useState } from "react";
import { Loader2, Shield } from "lucide-react";
import { toast } from "sonner";
import ApiService from "@/services/api.service";
import { PERMISSION_LABELS } from "@/lib/discord";
import {
  ALL_PERMISSIONS,
  DiscordRoleInfo,
  PermissionFlag,
  RolePermissionsConfig,
} from "@jukebot/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface PermissionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guildId: string;
}

export function PermissionsDialog({
  open,
  onOpenChange,
  guildId,
}: PermissionsDialogProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [roles, setRoles] = useState<DiscordRoleInfo[]>([]);
  const [config, setConfig] = useState<RolePermissionsConfig | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    ApiService.getGuildAccess(guildId)
      .then((res) => {
        setRoles(res.data.roles);
        setConfig(res.data.config);
        const everyoneRole =
          res.data.roles.find((r) => r.isEveryone) ?? res.data.roles[0];
        if (everyoneRole) setSelectedRoleId(everyoneRole.id);
      })
      .catch(() => {
        toast.error("Impossible de charger les rôles Discord.");
      })
      .finally(() => setLoading(false));
  }, [open, guildId]);

  const toggleFlag = (roleId: string, flag: PermissionFlag) => {
    if (!config) return;
    const current = config.rolePermissions[roleId] ?? [];
    const exists = current.includes(flag);
    const updated = exists
      ? current.filter((f) => f !== flag)
      : [...current, flag];

    setConfig({
      ...config,
      rolePermissions: {
        ...config.rolePermissions,
        [roleId]: updated,
      },
    });
  };

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
      await ApiService.updatePermissions(guildId, {
        openJamMode: config.openJamMode,
        rolePermissions: config.rolePermissions,
      });
      toast.success("Permissions enregistrées et synchronisées !");
      onOpenChange(false);
    } catch {
      toast.error("Échec de l'enregistrement des permissions.");
    } finally {
      setSaving(false);
    }
  };

  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const activeFlags = config?.rolePermissions[selectedRoleId] ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-[#12121d] border-white/10">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="size-5 text-violet-400" />
            Permissions des rôles Discord
          </DialogTitle>
          <DialogDescription>
            Le propriétaire du serveur et les administrateurs Discord disposent
            toujours de 100% des droits.
          </DialogDescription>
        </DialogHeader>

        {loading || !config ? (
          <div className="py-12 flex items-center justify-center text-muted-foreground gap-2">
            <Loader2 className="size-4 animate-spin" />
            Chargement des rôles...
          </div>
        ) : (
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-medium">Mode Open Jam (Soirée libre)</p>
                <p className="text-xs text-muted-foreground">
                  Autorise tous les membres à ajouter, organiser et contrôler le
                  lecteur sans rôle DJ.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.openJamMode}
                onChange={(e) =>
                  setConfig({ ...config, openJamMode: e.target.checked })
                }
                className="size-4 accent-violet-500"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-5 max-h-72 overflow-y-auto space-y-1 pr-1">
                {roles.map((role) => {
                  const count = (config.rolePermissions[role.id] ?? []).length;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => setSelectedRoleId(role.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center justify-between transition-colors ${
                        selectedRoleId === role.id
                          ? "bg-violet-500/20 border border-violet-500/40 text-white"
                          : "hover:bg-white/5 border border-transparent text-muted-foreground"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="size-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: role.color }}
                        />
                        <span className="truncate">{role.name}</span>
                      </span>
                      {count > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white/80">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="sm:col-span-7 space-y-2 max-h-72 overflow-y-auto pr-1">
                {selectedRole ? (
                  ALL_PERMISSIONS.map((flag) => {
                    const checked = activeFlags.includes(flag);
                    const info = PERMISSION_LABELS[flag];
                    return (
                      <label
                        key={flag}
                        className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] p-2.5 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFlag(selectedRole.id, flag)}
                          className="mt-1 size-4 accent-violet-500"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium leading-tight">
                            {info.label}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {info.description}
                          </p>
                        </div>
                      </label>
                    );
                  })
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Sélectionnez un rôle à configurer.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            onClick={() => void handleSave()}
            disabled={loading || saving || !config}
          >
            {saving && <Loader2 className="size-4 mr-2 animate-spin" />}
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
