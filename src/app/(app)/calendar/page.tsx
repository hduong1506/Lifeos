"use client";

import { useEffect, useMemo, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import rrulePlugin from "@fullcalendar/rrule";
import type { EventClickArg, EventDropArg, DateSelectArg, EventInput as FcEvent } from "@fullcalendar/core";
import type { EventResizeDoneArg } from "@fullcalendar/interaction";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import { useProfile, useSettings } from "@/hooks/use-account";
import { createEvent, deleteEvent, listEvents, updateEvent, type EventInput } from "@/services/events";
import { listTasks } from "@/services/tasks";
import { allDayToUtc, browserTimeZone, combineDateTime, timeOf, toDateKey, utcToAllDayKey } from "@/lib/dates";
import { PALETTE_HEX_LIGHT, PALETTE_LABEL_VI } from "@/lib/palette";
import { PALETTE_COLORS, type CalendarEvent, type PaletteColor } from "@/types/models";

function CalendarInner() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const { data: profile } = useProfile();
  const { data: settings } = useSettings();

  const calRef = useRef<FullCalendar>(null);
  const [view, setView] = useState<"dayGridMonth" | "timeGridWeek" | "timeGridDay">("dayGridMonth");
  const [titleText, setTitleText] = useState("");
  const [range, setRange] = useState<{ start: string; end: string }>({
    start: new Date(Date.now() - 45 * 86400_000).toISOString(),
    end: new Date(Date.now() + 60 * 86400_000).toISOString(),
  });
  const [showTasks, setShowTasks] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [seedRange, setSeedRange] = useState<{ start: Date; end: Date; allDay: boolean } | null>(null);
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null);

  const tz = profile?.timezone || browserTimeZone();

  const { data: events = [] } = useQuery({
    queryKey: ["events", range.start, range.end],
    queryFn: () => listEvents(range.start, range.end),
  });
  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks", false],
    queryFn: () => listTasks(),
    enabled: showTasks,
  });

  useEffect(() => {
    if (params.get("new") === "1") {
      setEditing(null);
      setSeedRange(null);
      setModalOpen(true);
      router.replace("/calendar");
    } else if (params.get("event") && events.length > 0) {
      const found = events.find((e) => e.id === params.get("event"));
      if (found) {
        setEditing(found);
        setModalOpen(true);
      }
    }
  }, [params, events, router]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["events"] });

  const saveMut = useMutation({
    mutationFn: ({ id, payload }: { id?: string; payload: EventInput }) =>
      id ? updateEvent(id, payload) : createEvent(payload),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      toast({ title: t("common.saved"), tone: "success" });
    },
    onError: () => toast({ title: t("errors.unknown"), tone: "error" }),
  });

  const delMut = useMutation({
    mutationFn: deleteEvent,
    onSuccess: () => {
      invalidate();
      setDeleting(null);
      setModalOpen(false);
      toast({ title: t("common.delete"), tone: "success" });
    },
  });

  const fcEvents = useMemo<FcEvent[]>(() => {
    const mapped: FcEvent[] = events.map((ev) => {
      const color = PALETTE_HEX_LIGHT[ev.color] ?? PALETTE_HEX_LIGHT.accent;
      const base: FcEvent = {
        id: ev.id,
        title: ev.title,
        allDay: ev.all_day,
        backgroundColor: color,
        borderColor: color,
        extendedProps: { kind: "event", raw: ev },
      };
      if (ev.rrule) {
        base.rrule = ev.rrule;
        const durMs = Math.max(15 * 60_000, new Date(ev.end_at).getTime() - new Date(ev.start_at).getTime());
        base.duration = { milliseconds: durMs };
      } else {
        base.start = ev.all_day ? utcToAllDayKey(ev.start_at) : ev.start_at;
        base.end = ev.all_day ? utcToAllDayKey(ev.end_at) : ev.end_at;
      }
      return base;
    });

    if (showTasks) {
      for (const task of tasks) {
        if (!task.due_at || task.parent_id || task.status === "archived") continue;
        mapped.push({
          id: `task:${task.id}`,
          title: `✓ ${task.title}`,
          start: task.due_all_day ? toDateKey(new Date(task.due_at)) : task.due_at,
          allDay: task.due_all_day,
          editable: false,
          backgroundColor: task.status === "completed" ? "#647C69" : "#242522",
          borderColor: task.status === "completed" ? "#647C69" : "#242522",
          extendedProps: { kind: "task", taskId: task.id },
        });
      }
    }
    return mapped;
  }, [events, tasks, showTasks]);

  const changeView = (next: "dayGridMonth" | "timeGridWeek" | "timeGridDay") => {
    setView(next);
    calRef.current?.getApi().changeView(next);
  };

  const handleSelect = (info: DateSelectArg) => {
    setEditing(null);
    setSeedRange({ start: info.start, end: info.end, allDay: info.allDay });
    setModalOpen(true);
  };

  const handleEventClick = (info: EventClickArg) => {
    const props = info.event.extendedProps;
    if (props.kind === "task") {
      router.push(`/tasks?task=${props.taskId}`);
      return;
    }
    setEditing(props.raw as CalendarEvent);
    setSeedRange(null);
    setModalOpen(true);
  };

  const handleDropOrResize = (info: EventDropArg | EventResizeDoneArg) => {
    const props = info.event.extendedProps;
    if (props.kind !== "event") {
      info.revert();
      return;
    }
    const raw = props.raw as CalendarEvent;
    if (raw.rrule) {
      info.revert();
      return;
    }
    const start = info.event.start;
    const end = info.event.end ?? (start ? new Date(start.getTime() + 3600_000) : null);
    if (!start || !end) return;
    saveMut.mutate({
      id: raw.id,
      payload: {
        title: raw.title,
        start_at: info.event.allDay ? allDayToUtc(toDateKey(start)) : start.toISOString(),
        end_at: info.event.allDay ? allDayToUtc(toDateKey(end)) : end.toISOString(),
        all_day: info.event.allDay,
      },
    });
  };

  return (
    <PageTransition className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="xs" onClick={() => calRef.current?.getApi().today()}>
            {t("common.today")}
          </Button>
          <div className="inline-flex">
            <Button variant="ghost" size="icon" onClick={() => calRef.current?.getApi().prev()} aria-label="Previous">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => calRef.current?.getApi().next()} aria-label="Next">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <h2 className="text-base font-semibold tracking-tight">{titleText}</h2>
          <span className="hidden md:inline font-mono text-2xs text-muted bg-sunken px-2 py-0.5 rounded">{tz}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer mr-1">
            <input
              type="checkbox"
              checked={showTasks}
              onChange={(e) => setShowTasks(e.target.checked)}
              className="accent-accent"
            />
            {t("calendar.showTasks")}
          </label>

          <div className="inline-flex rounded-md border border-line bg-surface p-0.5 text-xs">
            {(
              [
                ["timeGridDay", t("calendar.day")],
                ["timeGridWeek", t("calendar.week")],
                ["dayGridMonth", t("calendar.month")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => changeView(id)}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  view === id ? "bg-sunken text-fg" : "text-muted hover:text-fg"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditing(null);
              setSeedRange(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            {t("calendar.newEvent")}
          </Button>
        </div>
      </div>

      <div className="glass-panel p-4 sm:p-5">
        <FullCalendar
          ref={calRef}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, rrulePlugin]}
          initialView="dayGridMonth"
          headerToolbar={false}
          locale={locale}
          firstDay={settings?.week_starts_on ?? 1}
          height="auto"
          selectable
          editable
          dayMaxEvents={3}
          nowIndicator
          events={fcEvents}
          select={handleSelect}
          eventClick={handleEventClick}
          eventDrop={handleDropOrResize}
          eventResize={handleDropOrResize}
          datesSet={(arg) => {
            setTitleText(arg.view.title);
            setRange({ start: arg.startStr, end: arg.endStr });
          }}
        />
      </div>

      <EventEditorModal
        open={modalOpen}
        event={editing}
        seedRange={seedRange}
        timezone={tz}
        onClose={() => setModalOpen(false)}
        onSave={(payload, id) => saveMut.mutate({ id, payload })}
        onDelete={editing ? () => setDeleting(editing) : undefined}
        loading={saveMut.isPending}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && delMut.mutate(deleting.id)}
        title={t("common.confirmDeleteTitle")}
        description={t("common.confirmDeleteDesc")}
        loading={delMut.isPending}
      />
    </PageTransition>
  );
}

function EventEditorModal({
  open,
  event,
  seedRange,
  timezone,
  onClose,
  onSave,
  onDelete,
  loading,
}: {
  open: boolean;
  event: CalendarEvent | null;
  seedRange: { start: Date; end: Date; allDay: boolean } | null;
  timezone: string;
  onClose: () => void;
  onSave: (payload: EventInput, id?: string) => void;
  onDelete?: () => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("10:00");
  const [repeatFreq, setRepeatFreq] = useState("");
  const [color, setColor] = useState<PaletteColor>("accent");

  useEffect(() => {
    if (!open) return;
    if (event) {
      setTitle(event.title);
      setDescription(event.description ?? "");
      setLocation(event.location ?? "");
      setAllDay(event.all_day);
      setColor(event.color);
      if (event.all_day) {
        setStartDate(utcToAllDayKey(event.start_at));
        setEndDate(utcToAllDayKey(event.end_at));
      } else {
        const s = new Date(event.start_at);
        const e = new Date(event.end_at);
        setStartDate(toDateKey(s));
        setStartTime(timeOf(s));
        setEndDate(toDateKey(e));
        setEndTime(timeOf(e));
      }
      const freqMatch = event.rrule?.match(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/);
      setRepeatFreq(freqMatch ? freqMatch[1]! : "");
    } else {
      const s = seedRange?.start ?? new Date();
      const e = seedRange?.end ?? new Date(s.getTime() + 3600_000);
      setTitle("");
      setDescription("");
      setLocation("");
      setAllDay(seedRange?.allDay ?? false);
      setStartDate(toDateKey(s));
      setStartTime(timeOf(s));
      setEndDate(toDateKey(e));
      setEndTime(timeOf(e));
      setRepeatFreq("");
      setColor("accent");
    }
  }, [open, event, seedRange]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate) return;
    const start_at = allDay ? allDayToUtc(startDate) : combineDateTime(startDate, startTime).toISOString();
    const end_at = allDay ? allDayToUtc(endDate || startDate) : combineDateTime(endDate || startDate, endTime).toISOString();
    const dtStart = start_at.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const rrule = repeatFreq ? `DTSTART:${dtStart}\nRRULE:FREQ=${repeatFreq}` : null;

    onSave(
      {
        title: title.trim(),
        description: description.trim() || null,
        location: location.trim() || null,
        start_at,
        end_at: end_at >= start_at ? end_at : start_at,
        all_day: allDay,
        timezone,
        rrule,
        color,
      },
      event?.id,
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={event ? t("common.edit") : t("calendar.newEvent")}
      footer={
        <div className="flex items-center justify-between w-full">
          <div>
            {onDelete && (
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10" onClick={onDelete}>
                <Trash2 className="h-3.5 w-3.5" />
                {t("common.delete")}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" size="sm" onClick={submit} loading={loading}>
              {t("common.save")}
            </Button>
          </div>
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label>{t("common.title")}</Label>
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>

        <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="accent-accent" />
          {t("calendar.allDay")}
        </label>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("calendar.start")}</Label>
            <div className="flex gap-2">
              <Input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              {!allDay && <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-28" />}
            </div>
          </div>
          <div>
            <Label>{t("calendar.end")}</Label>
            <div className="flex gap-2">
              <Input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              {!allDay && <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-28" />}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("calendar.repeat")}</Label>
            <Select value={repeatFreq} onChange={(e) => setRepeatFreq(e.target.value)}>
              <option value="">{t("tasks.recurrences.none")}</option>
              <option value="DAILY">{t("tasks.recurrences.daily")}</option>
              <option value="WEEKLY">{t("tasks.recurrences.weekly")}</option>
              <option value="MONTHLY">{t("tasks.recurrences.monthly")}</option>
              <option value="YEARLY">{t("tasks.recurrences.yearly")}</option>
            </Select>
          </div>
          <div>
            <Label>Màu sắc</Label>
            <Select value={color} onChange={(e) => setColor(e.target.value as PaletteColor)}>
              {PALETTE_COLORS.map((c) => (
                <option key={c} value={c}>
                  {PALETTE_LABEL_VI[c]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <Label>{t("calendar.location")}</Label>
          <Input value={location} onChange={(e) => setLocation(e.target.value)} />
        </div>

        <div>
          <Label>{t("common.description")}</Label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </div>
      </form>
    </Modal>
  );
}

export default function CalendarPage() {
  return (
    <Suspense>
      <CalendarInner />
    </Suspense>
  );
}
