"use client";

import React, { useState } from "react";
import { Search, Car, Hash, CheckCircle2, AlertTriangle, XCircle, ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { MOCK_PARTS } from "@/lib/mock-data";
import { PartWithInventory } from "@/types/inventory";

export function VehicleSearchWidget() {
  const [searchMode, setSearchMode] = useState<"oem" | "vehicle">("oem");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMake, setSelectedMake] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [results, setResults] = useState<PartWithInventory[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Marka listesi
  const availableMakes = ["Volkswagen", "Audi", "Seat", "Skoda", "BMW"];
  const modelsByMake: Record<string, string[]> = {
    Volkswagen: ["Golf VII", "Passat B8", "Tiguan II", "Caddy IV", "Transporter T6"],
    Audi: ["A3 8V", "A4 B9"],
    Seat: ["Leon 5F"],
    Skoda: ["Octavia 5E"],
    BMW: ["3 Serisi F30"],
  };

  const handleOemSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    const q = searchQuery.trim().toLowerCase().replace(/\s+/g, "");
    const filtered = MOCK_PARTS.filter(
      (p) =>
        p.oem_number.toLowerCase().replace(/\s+/g, "").includes(q) ||
        (p.hkn_sku || p.sku || "").toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.barcodes.some((b) => b.includes(q))
    );

    setResults(filtered);
    setHasSearched(true);
  };

  const handleVehicleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMake) return;

    const filtered = MOCK_PARTS.filter((p) =>
      p.compatibility.some((c) => {
        const makeMatch = c.make.toLowerCase() === selectedMake.toLowerCase();
        const modelMatch = selectedModel
          ? c.model.toLowerCase() === selectedModel.toLowerCase()
          : true;
        return makeMatch && modelMatch;
      })
    );

    setResults(filtered);
    setHasSearched(true);
  };

  return (
    <div id="search" className="w-full max-w-4xl mx-auto rounded-2xl border border-industrial-steel/40 bg-card/90 backdrop-blur-md shadow-2xl p-6 md:p-8">
      {/* Sekmeler */}
      <div className="flex border-b border-border mb-6">
        <button
          type="button"
          onClick={() => {
            setSearchMode("oem");
            setHasSearched(false);
          }}
          className={`flex items-center gap-2 pb-3 px-4 font-semibold text-sm transition-colors border-b-2 ${
            searchMode === "oem"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Hash className="w-4 h-4" />
          OEM / Parça No ile Sorgu
        </button>

        <button
          type="button"
          onClick={() => {
            setSearchMode("vehicle");
            setHasSearched(false);
          }}
          className={`flex items-center gap-2 pb-3 px-4 font-semibold text-sm transition-colors border-b-2 ${
            searchMode === "vehicle"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Car className="w-4 h-4" />
          Araca Göre Parça Bul
        </button>
      </div>

      {/* OEM Form */}
      {searchMode === "oem" && (
        <form onSubmit={handleOemSearch} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Örn: 5Q0698151B veya Fren Balatası..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-12 text-base font-mono uppercase"
            />
          </div>
          <Button type="submit" size="lg" className="h-12 px-8 font-bold gap-2">
            <Search className="w-4 h-4" />
            Parça Sorgula
          </Button>
        </form>
      )}

      {/* Araç Form */}
      {searchMode === "vehicle" && (
        <form onSubmit={handleVehicleSearch} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1 text-muted-foreground">Marka</label>
            <select
              value={selectedMake}
              onChange={(e) => {
                setSelectedMake(e.target.value);
                setSelectedModel("");
              }}
              className="w-full h-12 rounded-md border border-input bg-background px-3 text-sm focus:ring-2 focus:ring-primary outline-none"
            >
              <option value="">Marka Seçiniz</option>
              {availableMakes.map((make) => (
                <option key={make} value={make}>{make}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1 text-muted-foreground">Model</label>
            <select
              value={selectedModel}
              disabled={!selectedMake}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full h-12 rounded-md border border-input bg-background px-3 text-sm focus:ring-2 focus:ring-primary outline-none disabled:opacity-50"
            >
              <option value="">Tüm Modeller</option>
              {selectedMake &&
                modelsByMake[selectedMake]?.map((model) => (
                  <option key={model} value={model}>{model}</option>
                ))}
            </select>
          </div>

          <div className="flex items-end">
            <Button type="submit" size="lg" className="w-full h-12 font-bold gap-2" disabled={!selectedMake}>
              <Car className="w-4 h-4" />
              Uyumlu Parçaları Listele
            </Button>
          </div>
        </form>
      )}

      {/* Arama Sonuçları */}
      {hasSearched && (
        <div className="mt-8 pt-6 border-t border-border">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold tracking-wider text-muted-foreground uppercase">
              Bulunan Parçalar ({results.length})
            </h3>
            <span className="text-xs text-muted-foreground">Gerçek Zamanlı Depo Envanteri</span>
          </div>

          {results.length === 0 ? (
            <div className="text-center py-8 rounded-lg border border-dashed border-border p-6">
              <p className="text-sm font-medium text-foreground">Aradığınız kriterlere uygun parça bulunamadı.</p>
              <p className="text-xs text-muted-foreground mt-1">
                Lütfen OEM kodunu kontrol ediniz veya toptan sipariş için çağrı merkezimizi arayınız.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((part) => {
                const isCritical = part.available_stock <= (part.critical_stock_threshold ?? 3);
                const isOut = part.available_stock === 0;

                return (
                  <div
                    key={part.id}
                    className="flex flex-col md:flex-row md:items-center justify-between p-4 rounded-xl border border-border bg-background/60 hover:border-primary/50 transition-colors gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-foreground text-base">{part.name}</span>
                        <Badge variant="secondary" className="text-xs">{part.brand}</Badge>
                        <Badge variant="shelf">{part.hkn_sku}</Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground font-mono">
                        <span>OEM: <strong className="text-foreground">{part.oem_number}</strong></span>
                        <span>•</span>
                        <span>Kategori: {part.category}</span>
                        <span>•</span>
                        <span>Raf: {part.locations[0]?.location_code ?? "Ana Depo"}</span>
                      </div>

                      {/* Araç Uyumluluk Önizlemesi */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {part.compatibility.map((comp, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center text-[10px] bg-secondary/80 text-secondary-foreground px-2 py-0.5 rounded"
                          >
                            {comp.make} {comp.model} ({comp.years})
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex sm:flex-row md:flex-col items-start md:items-end justify-between md:justify-center border-t md:border-t-0 pt-3 md:pt-0 gap-2">
                      <div className="flex items-center gap-1.5 font-medium text-xs">
                        {isOut ? (
                          <span className="flex items-center gap-1 text-destructive">
                            <XCircle className="w-3.5 h-3.5" /> Stokta Yok
                          </span>
                        ) : isCritical ? (
                          <span className="flex items-center gap-1 text-amber-500">
                            <AlertTriangle className="w-3.5 h-3.5" /> Son {part.available_stock} {part.unit}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-emerald-500 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Stokta Mevcut ({part.available_stock} {part.unit})
                          </span>
                        )}
                      </div>

                      <div className="text-right">
                        <span className="text-lg font-mono font-black text-foreground">
                          {(part.sale_price || part.sale_price_try || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} ₺
                        </span>
                        <span className="text-[10px] text-muted-foreground block">+ KDV</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
