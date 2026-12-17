"use client";

import { useState, useEffect } from "react";
import {
  Globe,
  Save,
  Loader2,
  Plus,
  Trash2,
  RefreshCw,
  DollarSign,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import { AdminModal, AdminConfirm, AdminLoadError, AdminSkeleton, useAdminToast, describeAdminError } from "@/components/admin/AdminUi";

interface PlanPrice {
  monthly: number;
  yearly: number;
}

interface CountryEntry {
  country: string;
  currency: string;
  currencySymbol: string;
  enabled: boolean;
  plans: {
    basic: PlanPrice;
    growth: PlanPrice;
  };
}

interface CountryPricingDoc {
  version: number;
  countries: Record<string, CountryEntry>;
  updatedAt: string;
}

const EMPTY_PLAN: PlanPrice = { monthly: 0, yearly: 0 };

const EMPTY_COUNTRY: CountryEntry = {
  country: "",
  currency: "",
  currencySymbol: "",
  enabled: true,
  plans: {
    basic: { ...EMPTY_PLAN },
    growth: { ...EMPTY_PLAN },
  },
};

const PLAN_TIERS = ["basic", "growth"] as const;

export function CountryPricingSection() {
  const [pricing, setPricing] = useState<CountryPricingDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bumping, setBumping] = useState(false);
  const [editingCountry, setEditingCountry] = useState<string | null>(null);
  const [editData, setEditData] = useState<CountryEntry | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCountry, setNewCountry] = useState({ code: "", ...EMPTY_COUNTRY });
  const { toasts, notify } = useAdminToast();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmBump, setConfirmBump] = useState(false);

  useEffect(() => {
    loadPricing();
  }, []);

  const loadPricing = async () => {
    try {
      const res = await fetch("/api/admin/country-pricing");
      if (!res.ok) throw new Error(`Failed to load country pricing (HTTP ${res.status})`);
      const data = await res.json();
      setPricing(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(describeAdminError(err, undefined, "Failed to load country pricing"));
    } finally {
      setLoading(false);
    }
  };

  const showToast = (type: "success" | "error", message: string) => notify(type, message);

  const handleEdit = (code: string, entry: CountryEntry) => {
    setEditingCountry(code);
    setEditData({ ...entry, plans: { ...entry.plans } });
  };

  const handleSave = async () => {
    if (!editingCountry || !editData) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/country-pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode: editingCountry,
          updates: editData,
        }),
      });
      if (res.ok) {
        showToast("success", `${editingCountry} pricing updated`);
        setEditingCountry(null);
        setEditData(null);
        await loadPricing();
      } else {
        const err = await res.json();
        showToast("error", err.error || "Failed to save");
      }
    } catch {
      showToast("error", "Network error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddCountry = async () => {
    if (!newCountry.code || !newCountry.currency) {
      showToast("error", "Country code and currency are required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/country-pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode: newCountry.code,
          updates: {
            country: newCountry.country || newCountry.code,
            currency: newCountry.currency,
            currencySymbol: newCountry.currencySymbol,
            enabled: newCountry.enabled,
            plans: newCountry.plans,
          },
          isNew: true,
        }),
      });
      if (res.ok) {
        showToast("success", `${newCountry.code} added`);
        setShowAddModal(false);
        setNewCountry({ code: "", ...EMPTY_COUNTRY });
        await loadPricing();
      } else {
        const err = await res.json();
        showToast("error", err.error || "Failed to add");
      }
    } catch {
      showToast("error", "Network error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (code: string) => {
    try {
      const res = await fetch("/api/admin/country-pricing", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ countryCode: code }),
      });
      if (res.ok) {
        showToast("success", `${code} removed`);
        await loadPricing();
      } else {
        showToast("error", `Could not remove ${code} (HTTP ${res.status}). Try again.`);
      }
    } catch {
      showToast("error", "Could not remove the country. Check your connection and try again.");
    } finally {
      setConfirmDelete(null);
    }
  };

  const handleToggle = async (code: string, enabled: boolean) => {
    try {
      const res = await fetch("/api/admin/country-pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode: code,
          updates: { enabled },
        }),
      });
      if (res.ok) {
        await loadPricing();
      } else {
        showToast("error", `Could not update ${code} (HTTP ${res.status}). Try again.`);
      }
    } catch {
      showToast("error", "Could not update the country. Check your connection and try again.");
    }
  };

  const handleBumpVersion = async () => {
    setBumping(true);
    try {
      const res = await fetch("/api/admin/country-pricing/version", {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        showToast("success", `Version bumped to ${data.version}`);
        await loadPricing();
      } else {
        showToast("error", `Could not bump the version (HTTP ${res.status}). Try again.`);
      }
    } catch {
      showToast("error", "Could not bump the version. Check your connection and try again.");
    } finally {
      setBumping(false);
      setConfirmBump(false);
    }
  };

  const updatePlanPrice = (
    plan: (typeof PLAN_TIERS)[number],
    cycle: "monthly" | "yearly",
    value: string
  ) => {
    if (!editData) return;
    const num = parseInt(value) || 0;
    setEditData({
      ...editData,
      plans: {
        ...editData.plans,
        [plan]: { ...editData.plans[plan], [cycle]: num },
      },
    });
  };

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading country pricing">
        <h2 className="text-lg font-semibold text-white">Country Pricing</h2>
        <AdminSkeleton height={40} />
        <AdminSkeleton height={256} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <h2 className="text-lg font-semibold text-white">Country Pricing</h2>
        <AdminLoadError
          what="country pricing"
          message={loadError}
          onRetry={() => {
            setLoading(true);
            loadPricing();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Globe className="w-5 h-5 text-indigo-400" />
          <div>
            <h2 className="text-lg font-semibold text-white">Country Pricing</h2>
            <p className="text-sm text-slate-400">
              Manage regional pricing for each country. Version: {pricing?.version || 1}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setConfirmBump(true)}
            disabled={bumping}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-300 bg-slate-800/80 border border-slate-700 rounded-xl hover:bg-slate-700 hover:text-white disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${bumping ? "animate-spin" : ""}`} />
            Bump Version
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-lg shadow-indigo-600/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            Add Country
          </button>
        </div>
      </div>

      {/* Pricing Table */}
      <div className="bg-slate-900/60 rounded-2xl border border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/60">
                <th scope="col" className="text-left px-4 py-3.5 font-medium text-slate-400 text-xs uppercase tracking-wider">Country</th>
                <th scope="col" className="text-left px-4 py-3.5 font-medium text-slate-400 text-xs uppercase tracking-wider">Currency</th>
                <th scope="col" className="text-right px-4 py-3.5 font-medium text-slate-400 text-xs uppercase tracking-wider">Basic (mo)</th>
                <th scope="col" className="text-right px-4 py-3.5 font-medium text-slate-400 text-xs uppercase tracking-wider">Growth (mo)</th>
                <th scope="col" className="text-center px-4 py-3.5 font-medium text-slate-400 text-xs uppercase tracking-wider">Active</th>
                <th scope="col" className="text-right px-4 py-3.5 font-medium text-slate-400 text-xs uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {pricing?.countries &&
                Object.entries(pricing.countries)
                  .sort(([, a], [, b]) => a.country.localeCompare(b.country))
                  .map(([code, entry]) => (
                    <tr
                      key={code}
                      className={`hover:bg-slate-800/40 transition-colors ${!entry.enabled ? "opacity-70" : ""
                        }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">{code}</span>
                          <span className="text-slate-400">{entry.country}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        {entry.currencySymbol} {entry.currency}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-slate-200">
                        {entry.plans.basic.monthly.toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-slate-200">
                        {entry.plans.growth.monthly.toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          onClick={() => handleToggle(code, !entry.enabled)}
                          className="text-slate-500 hover:text-slate-300 transition-colors inline-flex items-center justify-center gap-1.5 text-xs"
                          aria-pressed={entry.enabled}
                          aria-label={`${entry.enabled ? "Disable" : "Enable"} pricing for ${code}`}
                        >
                          {entry.enabled ? (
                            <ToggleRight className="w-6 h-6 text-emerald-400" />
                          ) : (
                            <ToggleLeft className="w-6 h-6 text-slate-600" />
                          )}
                          <span>{entry.enabled ? "On" : "Off"}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleEdit(code, entry)}
                            className="px-2.5 py-1 text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10 rounded-lg transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => setConfirmDelete(code)}
                            className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                            aria-label={`Delete pricing for ${code}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      <AdminModal
        open={Boolean(editingCountry && editData)}
        title={editingCountry && editData ? `Edit ${editingCountry} - ${editData.country}` : "Edit country"}
        description={editData ? `${editData.currencySymbol} ${editData.currency}` : undefined}
        size="wide"
        dirty
        onClose={() => {
          setEditingCountry(null);
          setEditData(null);
        }}
        footer={
          <>
            <button
                onClick={() => {
                  setEditingCountry(null);
                  setEditData(null);
                }}
                className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-lg shadow-indigo-600/20 disabled:opacity-50 transition-all"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Changes
              </button>
          </>
        }
      >
        {editData ? (
            <div className="space-y-6">
              {PLAN_TIERS.map((tier) => (
                <div key={tier} className="space-y-2">
                  <h4 className="text-sm font-medium text-slate-300 capitalize">{tier}</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Monthly</label>
                      <input
                        type="number"
                        value={editData.plans[tier].monthly}
                        onChange={(e) => updatePlanPrice(tier, "monthly", e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Yearly</label>
                      <input
                        type="number"
                        value={editData.plans[tier].yearly}
                        onChange={(e) => updatePlanPrice(tier, "yearly", e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
        ) : null}
      </AdminModal>

      {/* Add Country Modal */}
      <AdminModal
        open={showAddModal}
        title="Add country"
        dirty
        onClose={() => {
          setShowAddModal(false);
          setNewCountry({ code: "", ...EMPTY_COUNTRY });
        }}
        footer={
          <>
            <button
                onClick={() => {
                  setShowAddModal(false);
                  setNewCountry({ code: "", ...EMPTY_COUNTRY });
                }}
                className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAddCountry}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-lg shadow-indigo-600/20 disabled:opacity-50 transition-all"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                Add Country
              </button>
          </>
        }
      >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Country Code (ISO 2)</label>
                  <input
                    type="text"
                    value={newCountry.code}
                    onChange={(e) => setNewCountry({ ...newCountry, code: e.target.value.toUpperCase() })}
                    placeholder="GH"
                    maxLength={2}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Country Name</label>
                  <input
                    type="text"
                    value={newCountry.country}
                    onChange={(e) => setNewCountry({ ...newCountry, country: e.target.value })}
                    placeholder="Ghana"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Currency</label>
                  <input
                    type="text"
                    value={newCountry.currency}
                    onChange={(e) => setNewCountry({ ...newCountry, currency: e.target.value.toUpperCase() })}
                    placeholder="GHS"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Symbol</label>
                  <input
                    type="text"
                    value={newCountry.currencySymbol}
                    onChange={(e) => setNewCountry({ ...newCountry, currencySymbol: e.target.value })}
                    placeholder="GH₵"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>
              {PLAN_TIERS.map((tier) => (
                <div key={tier} className="space-y-2">
                  <h4 className="text-sm font-medium text-slate-300 capitalize">{tier}</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Monthly</label>
                      <input
                        type="number"
                        value={newCountry.plans[tier].monthly}
                        onChange={(e) => {
                          const num = parseInt(e.target.value) || 0;
                          setNewCountry({
                            ...newCountry,
                            plans: {
                              ...newCountry.plans,
                              [tier]: { ...newCountry.plans[tier], monthly: num },
                            },
                          });
                        }}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Yearly</label>
                      <input
                        type="number"
                        value={newCountry.plans[tier].yearly}
                        onChange={(e) => {
                          const num = parseInt(e.target.value) || 0;
                          setNewCountry({
                            ...newCountry,
                            plans: {
                              ...newCountry.plans,
                              [tier]: { ...newCountry.plans[tier], yearly: num },
                            },
                          });
                        }}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
      </AdminModal>

      {toasts}

      <AdminConfirm
        open={Boolean(confirmDelete)}
        title="Delete country pricing"
        consequences={[
          "Checkout for this country falls back to default pricing.",
          "Existing subscriptions keep the pricing they already have.",
        ]}
        target={confirmDelete ? `${confirmDelete} - ${pricing?.countries?.[confirmDelete]?.country ?? ""}` : undefined}
        tone="danger"
        confirmLabel="Delete pricing"
        onConfirm={() => confirmDelete && handleDelete(confirmDelete)}
        onCancel={() => setConfirmDelete(null)}
      />

      <AdminConfirm
        open={confirmBump}
        title="Bump pricing version"
        consequences={["New subscriptions use the new pricing version. Existing subscriptions keep their current pricing."]}
        target={`Current version ${pricing?.version || 1}`}
        confirmLabel="Bump version"
        busy={bumping}
        onConfirm={handleBumpVersion}
        onCancel={() => setConfirmBump(false)}
      />
    </div>
  );
}
