'use client';

import React, { useState } from 'react';
import {
  Bus,
  CheckCircle2,
  Clock,
  Gauge,
  MapPin,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  BusSnapshot,
  Route as RouteEntity,
  Stop,
  StopETA,
  TransitEvent,
  UserRole,
} from '@/lib/api';
import { TripStatusFilter } from './types';
import { cn } from '@/lib/utils';
import { ROUTE_PALETTE } from './FleetSpatialMap';

interface RoutePanelProps {
  role: UserRole;
  routes: RouteEntity[];
  activeRoute: RouteEntity | null;
  stops: Stop[];
  snapshots: BusSnapshot[];
  selectedBusId: string | null;
  onSelectBus: (busId: string) => void;
  onResetTrip?: (busId: string) => Promise<void>;
  statusFilter: TripStatusFilter;
  onStatusFilterChange: (status: TripStatusFilter) => void;
  selectedRouteId: string;
  onRouteChange: (routeId: string) => void;
  stopETAs: StopETA[];
  transitEvents: TransitEvent[];
  onSelectStop?: (lat: number, lng: number) => void;
}

export function RoutePanel({
  role,
  routes,
  activeRoute,
  stops,
  snapshots,
  selectedBusId,
  onSelectBus,
  onResetTrip,
  statusFilter,
  onStatusFilterChange,
  selectedRouteId,
  onRouteChange,
  stopETAs,
  transitEvents,
  onSelectStop,
}: RoutePanelProps) {
  const [isResetting, setIsResetting] = useState<boolean>(false);

  const safeSnapshots = snapshots || [];
  const safeRoutes = routes || [];
  const safeStops = stops || [];
  const safeEtas = stopETAs || [];

  const isBusSelected = Boolean(
    selectedBusId &&
    selectedBusId !== 'ALL' &&
    selectedBusId !== 'all' &&
    selectedBusId !== ''
  );

  const activeBus = isBusSelected
    ? (safeSnapshots.find(
        (b) =>
          b &&
          (b.bus_id === selectedBusId ||
            b.fleet_code === selectedBusId ||
            b.plate_number === selectedBusId ||
            ('id' in b && (b as Record<string, unknown>).id === selectedBusId)),
      ) ??
      safeSnapshots[0] ??
      null)
    : (safeSnapshots.find((b) => b && selectedRouteId !== 'all' && b.route_id === selectedRouteId) ??
      safeSnapshots[0] ??
      null);

  const currentRoute = isBusSelected && activeBus?.route_id
    ? (safeRoutes.find((r) => r.id === activeBus.route_id) ??
       safeRoutes.find((r) => r.code === activeBus.route_code) ??
       safeRoutes[0] ??
       null)
    : (safeRoutes.find((r) => r.id === (selectedRouteId !== 'all' ? selectedRouteId : activeBus?.route_id)) ??
       activeRoute ??
       safeRoutes[0] ??
       null);

  const routeIndex = safeRoutes.findIndex((r) => r.id === currentRoute?.id);
  const routeColor =
    routeIndex >= 0
      ? ROUTE_PALETTE[routeIndex % ROUTE_PALETTE.length]
      : ROUTE_PALETTE[0];

  const handleReset = async (busId: string) => {
    if (!onResetTrip || isResetting) return;
    setIsResetting(true);
    try {
      await onResetTrip(busId);
    } finally {
      setIsResetting(false);
    }
  };

  const routeEtas = currentRoute
    ? safeEtas.filter((e) => {
        if (!e || e.route_id !== currentRoute.id) return false;
        if (isBusSelected && activeBus) {
          if (e.bus_id && activeBus.bus_id && e.bus_id !== activeBus.bus_id) return false;
          if (e.fleet_code && activeBus.fleet_code && e.fleet_code !== activeBus.fleet_code) return false;
        }
        return true;
      })
    : [];

  const sortedEtas = [...routeEtas].sort((a, b) => a.stop_sequence - b.stop_sequence);

  type StopRowItem = {
    id: string;
    sequence: number;
    name: string;
    code: string;
    lat: number;
    lng: number;
    status: string;
    etaMinutes: number;
    distMeters: number;
  };

  const stopRows: StopRowItem[] = [];

  if (sortedEtas.length > 0) {
    const seenIds = new Set<string>();
    for (const eta of sortedEtas) {
      if (!seenIds.has(eta.stop_id)) {
        seenIds.add(eta.stop_id);
        stopRows.push({
          id: eta.stop_id,
          sequence: eta.stop_sequence,
          name: eta.stop_name,
          code: eta.stop_code,
          lat: eta.stop_latitude,
          lng: eta.stop_longitude,
          status: eta.status || 'UPCOMING',
          etaMinutes: eta.eta_minutes,
          distMeters: eta.distance_meters,
        });
      }
    }
  } else if (currentRoute) {
    const rIdx = Math.max(0, safeRoutes.findIndex((r) => r.id === currentRoute.id));
    const matchingStops = safeStops.slice(rIdx * 5, rIdx * 5 + 5);
    const fallbackStops = matchingStops.length > 0 ? matchingStops : safeStops.slice(0, 5);
    fallbackStops.forEach((st, idx) => {
      stopRows.push({
        id: st.id,
        sequence: idx + 1,
        name: st.name,
        code: st.code,
        lat: st.latitude,
        lng: st.longitude,
        status: idx === 0 ? 'ARRIVING_NOW' : 'UPCOMING',
        etaMinutes: idx * 3.5,
        distMeters: idx * 800,
      });
    });
  }

  const isCompleted =
    activeBus?.bus_status === 'COMPLETED' || activeBus?.trip_status === 'JOURNEY_ENDED';
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(activeBus?.progress_pct ?? 0)),
  );
  const isDelayed =
    (activeBus?.delay_minutes !== undefined && activeBus.delay_minutes > 0.1) ||
    activeBus?.route_variant === 'ALTERNATE_ROUTE_2' ||
    activeBus?.is_detour;
  const delayDisplay = `+${(activeBus?.delay_minutes || 0).toFixed(1)}m traffic delay`;

  return (
    <div className="flex flex-col h-full max-h-[420px] md:max-h-[calc(100vh-180px)] overflow-hidden bg-white rounded-2xl shadow-sm border border-[#E5E3DA] p-3 font-sans text-[#162A22]">
      <div className="shrink-0 mb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <span
                className="size-2 rounded-full shrink-0"
                style={{ backgroundColor: routeColor }}
              />
              <h2 className="text-xs font-bold uppercase tracking-wider text-black/50">
                {currentRoute?.code || 'Corridor'} · {currentRoute?.name || 'Transit Route'}
              </h2>
            </div>
            <p className="text-[11px] text-black/60 font-medium mt-0.5">
              {role === 'DRIVER'
                ? 'Your assigned route and 5 sequential waypoints'
                : 'Real-time 5-stop arrival telemetry'}
            </p>
          </div>
          <span className="rounded-full border border-black/10 bg-[#F7F6F2] px-2 py-0.5 text-[10px] font-semibold text-black/70 shrink-0">
            {stopRows.length} stops
          </span>
        </div>
      </div>

      {activeBus && (
        <div className="shrink-0 mb-2">
          <div className="rounded-xl bg-[#F7F6F2] border border-black/[0.06] p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[#162A22]">
                <Bus className="size-3.5 text-[#162A22]" />
                {activeBus.fleet_code}
                <span className="font-normal text-black/50 text-[11px]">
                  | {activeBus.plate_number}
                </span>
              </span>
              <span className="text-[11px] font-semibold text-black/70">
                {Math.round(activeBus.speed_kmh * 10) / 10} km/h
              </span>
            </div>

            <div className="mt-1.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-black/10">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progressPercent}%`,
                    backgroundColor: isDelayed ? '#D97706' : routeColor,
                  }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-black/60 font-medium">
                <span>
                  {isCompleted
                    ? 'Journey concluded'
                    : isDelayed
                    ? delayDisplay
                    : `Progress: Stop #${activeBus.current_stop_sequence ?? 1}`}
                </span>
                <span>{progressPercent}%</span>
              </div>
            </div>

            <div className="mt-1.5 pt-1.5 border-t border-black/5 flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1 text-black/60">
                <Users className="size-3" />
                <span>
                  Load: <strong className="text-[#162A22]">{activeBus.occupancy}</strong> /{' '}
                  {activeBus.capacity}
                </span>
              </span>

              {isCompleted && (
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => handleReset(activeBus.bus_id)}
                  className="flex items-center gap-1 rounded-full bg-[#162A22] text-white px-2.5 py-0.5 text-[10px] font-semibold hover:bg-black disabled:opacity-50 transition-colors"
                >
                  <RotateCcw className="size-2.5" />
                  Reset ↺
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto pr-1 min-h-0 pb-4">
        <div className="flex items-center justify-between px-1 mb-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-black/40">
            Corridor Waypoints ({stopRows.length || 5})
          </span>
          <span className="text-[10px] text-black/40">Click stop to pan</span>
        </div>

        <div className="relative pl-5 space-y-1 py-0.5">
          <div className="absolute bottom-2 left-[7px] top-2 w-0.5 bg-black/10" />

          {stopRows.map((st) => {
            const isPassed =
              st.status === 'PASSED' ||
              isCompleted ||
              (activeBus?.current_stop_sequence ? st.sequence < activeBus.current_stop_sequence : false);
            const isArriving =
              !isPassed &&
              !isCompleted &&
              (st.status === 'ARRIVING_NOW' ||
                (activeBus?.current_stop_sequence === st.sequence &&
                  (activeBus?.trip_status === 'AT_STOP' || st.etaMinutes <= 0.5)));
            const isUpcoming = !isPassed && !isArriving;

            let countdownText = 'Passed';
            if (isArriving) {
              countdownText = 'Arriving now';
            } else if (isUpcoming) {
              if (st.etaMinutes >= 60) {
                countdownText = `~${Math.floor(st.etaMinutes / 60)}h ${Math.round(
                  st.etaMinutes % 60,
                )}m`;
              } else {
                countdownText = `~${Math.max(1, Math.round(st.etaMinutes))} min`;
              }
            }

            return (
              <div
                key={st.id}
                onClick={() => onSelectStop && onSelectStop(st.lat, st.lng)}
                className="relative flex items-center justify-between text-xs p-1 rounded-xl hover:bg-black/5 cursor-pointer transition-colors"
              >
                <span
                  className={cn(
                    'absolute -left-5 top-1/2 size-3 -translate-y-1/2 rounded-full border-2 bg-white transition-all',
                    isPassed
                      ? 'border-emerald-600 bg-emerald-600'
                      : isArriving
                      ? 'border-[#162A22] bg-[#162A22] ring-4 ring-emerald-500/20'
                      : 'border-black/30',
                  )}
                  style={{
                    backgroundColor: isPassed ? '#059669' : isArriving ? routeColor : '#FFFFFF',
                    borderColor: isPassed ? '#059669' : routeColor,
                  }}
                />

                <div className="min-w-0 pr-2">
                  <p
                    className={cn(
                      'text-xs font-semibold leading-tight truncate',
                      isPassed
                        ? 'text-black/40 line-through'
                        : isArriving
                        ? 'text-[#162A22] font-bold'
                        : 'text-[#162A22]',
                    )}
                  >
                    #{st.sequence} · {st.name}
                  </p>
                  <p className="text-[10px] text-black/40 font-medium">{st.code}</p>
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={cn(
                      'inline-block px-2 py-0.5 rounded-full text-[10px] font-bold',
                      isPassed
                        ? 'bg-emerald-50 text-emerald-700'
                        : isArriving
                        ? 'bg-emerald-100 text-emerald-900 animate-pulse'
                        : 'bg-black/5 text-black/70',
                    )}
                  >
                    {countdownText}
                  </span>
                  {isUpcoming && isDelayed && (
                    <div className="text-[9px] font-bold text-amber-700 mt-0.5">
                      +{((st.etaMinutes > 0 ? activeBus?.delay_minutes : 0) || 0).toFixed(1)}m delay
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default RoutePanel;
