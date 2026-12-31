window.__ModuleLoader__.load({
	id: "dsh-later",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  __panelAnchorProbeForTest: () => __panelAnchorProbeForTest,
  apply: () => apply,
  buildScheduleSummary: () => buildScheduleSummary,
  createScheduleSummaryStore: () => createScheduleSummaryStore,
  getScheduleSummaryStore: () => getScheduleSummaryStore,
  inject: () => inject,
  name: () => name,
  schedulesOfProjection: () => schedulesOfProjection,
  subscribeScheduleSummaryStore: () => subscribeScheduleSummaryStore,
  summarizeScheduleGroup: () => summarizeScheduleGroup,
  useScheduleSummary: () => useScheduleSummary
});
module.exports = __toCommonJS(index_exports);

// src/client/media-url.ts
function isAbsoluteWorkspacePath(path) {
  return path.startsWith("/") || /^[A-Za-z]:[/\\]/u.test(path) || path.startsWith("\\\\");
}
function fileMediaUrlFallback(base, path) {
  const okBase = /^https?:/u.test(base) || base.startsWith("dsh-app://app/");
  if (!okBase || !isAbsoluteWorkspacePath(path) || /^[/\\]{2}/u.test(path) || /[\u0000-\u001f\u007f]/u.test(path)) {
    return void 0;
  }
  return new URL(`api/file?path=${encodeURIComponent(path)}`, base).href;
}

// src/client/workspace-path-compat.ts
function fileMediaUrlCompat(base, path) {
  return fileMediaUrlFallback(base, path);
}

// src/domain.ts
var name = "dsh-later";

// src/locales/locale-id.ts
var LOCALE_IDS = ["zh", "en", "ja", "es", "fr", "de", "ru", "pt"];
function isLocaleId(id) {
  return id !== void 0 && LOCALE_IDS.includes(id);
}

// src/locale-format.ts
function formatPlaceholders(template, params) {
  return template.replace(
    /\{(\w+)\}/g,
    (_, key) => key in params ? String(params[key]) : `{${key}}`
  );
}
function pickDict(dicts, id) {
  const known = id !== void 0 && Object.prototype.hasOwnProperty.call(dicts, id);
  return dicts[known ? id : "zh"];
}

// src/client/locales/ui.ja.ts
var dict = {
  buttonSchedule: "予約送信",
  panelTitle: "予約リマインダー",
  reminderRowTitle: "予約リマインダー",
  close: "閉じる",
  quickGroupLabel: "クイック時刻オプション",
  quick10m: "10 分後",
  quick1h: "1 時間後",
  quickSmart: "勤務時間",
  quickCustom: "カスタム…",
  dateLabel: "日付",
  timeLabel: "時刻",
  today: "今日",
  tomorrow: "明日",
  taskListTitle: "設定済み",
  emptyTasks: "予約リマインダーはありません",
  deleteTask: "リマインダーを削除",
  editTask: "リマインダーを編集",
  editSave: "保存",
  editCancel: "キャンセル",
  editErrEmpty: "内容を空にはできません",
  editErrFailed: "変更に失敗しました：{message}",
  editErrNotAccepted: "コマンドが受け付けられませんでした",
  editErrCommandFailed: "コマンドが失敗しました",
  steerTask: "割り込み送信",
  steerAlreadySent: "割り込み済み",
  steerUnconfirmed: "配信を確認できませんでした。リマインダーは保持されているので再試行できます",
  steerRetry: "再試行",
  pauseTask: "リマインダーを一時停止",
  resumeTask: "リマインダーを再開",
  pausedLabel: "一時停止中",
  pauseUnsupportedKind: "一時停止できるのは「N 分後」型（after）のリマインダーだけです",
  panelCount: "予約リマインダー {n} 件",
  countdownLeft: "残り",
  dueAnyMoment: "まもなく送信",
  progressElapsed: "{percent}% 経過、",
  sending: "送信中…",
  statusUnconfirmed: "未確認 {n} 件",
  confirmAdd: "追加 · {time} に送信",
  confirmAddNoTime: "送信時刻を選択",
  promptFromDraft: "入力欄の内容をリマインダーの本文として使います",
  errPromptEmpty: "先に入力欄へ内容を入力してください",
  errPromptTooLong: "リマインダーの内容は {maxChars} 文字を超えられません",
  errTimePast: "未来の時刻を選んでください",
  errCreateFailed: "作成に失敗しました：{message}",
  errDeleteFailed: "削除に失敗しました：{message}",
  errNoSession: "有効なセッションがありません",
  errNotAcceptedStashed: "コマンドが受け付けられませんでした。ローカルに保存しました",
  presenceBadgeAria: "予約リマインダー {n} 件、次回 {time}",
  presenceOverdueAria: "予約リマインダー {n} 件が期限を過ぎ、送信待ちです",
  presenceTooltip: "次回 {time} · タスク {n} 件",
  presenceOverdueTooltip: "期限超過 · タスク {n} 件（セッションが空くのを待って送信）",
  presencePausedAria: "予約リマインダー {n} 件が一時停止中",
  presencePausedTooltip: "一時停止中 · タスク {n} 件",
  hoverScheduleStatus: "予約リマインダー {n} 件、次回 {time}",
  hoverScheduleOverdue: "予約リマインダー {n} 件が期限を過ぎ、送信待ちです",
  hoverSchedulePaused: "予約リマインダー {n} 件が一時停止中",
  facetScheduled: "予約タスク",
  relMinutes: "{m} 分後",
  relHours: "{h} 時間後",
  relTomorrow: "明日 {time}",
  relDate: "{date} {time}",
  relClock: "{time}",
  attachmentImage: "リマインダーの画像",
  attachmentFile: "リマインダーのファイル {name}",
  attachmentPendingSend: "送信後に表示",
  attachmentUnavailable: "画像を表示できません",
  attachmentMore: "ほかに {n} 件の添付があります（未表示）",
  bubbleMarkerLabel: "予約メッセージのマーカー",
  bubbleMarkerHint: "/later から届くメッセージに時計マーカーを付けます。left はバブルの左に常時表示、meta はバブルの上に小さく一行、hover は行にポインタを乗せたときだけ表示します。オフにすると描画を引き継がず、公式の見た目のままです。マーカーはカーネル 0.2.1 以降でのみ有効です。",
  bubbleMarkerOption_off: "オフ",
  presenceLabel: "サイドバーの状態表示",
  presenceHint: "サイドバーのセッション行に出る予約マークと、セッションのホバーカード内の予約行を制御します。オフにするとどちらも表示されず、公式の表示はそのままです。予約リマインドの作成と発火は通常どおりで、送信待ち一覧とパネルには影響しません。保存するとすぐに反映されます。",
  presenceOption_sidebarAndHover: "表示（カード含む）",
  presenceOption_off: "オフ",
  bubbleMarkerOption_left: "バブルの左",
  bubbleMarkerOption_meta: "バブルの上",
  bubbleMarkerOption_hover: "ホバー時",
  laterMarkerAria: "予約送信されたメッセージ、{time} に配信",
  laterMarkerTooltip: "予約送信 · {time} に配信",
  laterMarkerTooltipBatch: "予約送信 · {time} に配信 · {count} 件をまとめて",
  laterMarkerMeta: "予約送信 · {time}",
  actionCopy: "コピー",
  actionCopied: "コピーしました",
  clockMd: "{m}月{d}日",
  clockYmd: "{y}年{m}月{d}日",
  relPhraseOverdue: "期限切れ",
  relPhraseSoon: "まもなく送信",
  relPhraseMinutes: "約 {m} 分後",
  relPhraseHours: "約 {h} 時間後",
  relPhraseHoursMinutes: "約 {h} 時間 {m} 分後",
  relPhraseDays: "約 {d} 日後"
};
var ui_ja_default = dict;

// src/client/locales/ui.es.ts
var dict2 = {
  buttonSchedule: "Programar envío",
  panelTitle: "Recordatorios programados",
  reminderRowTitle: "Recordatorio programado",
  close: "Cerrar",
  quickGroupLabel: "Opciones rápidas de hora",
  quick10m: "En 10 minutos",
  quick1h: "En 1 hora",
  quickSmart: "Horario laboral",
  quickCustom: "Personalizado…",
  dateLabel: "Fecha",
  timeLabel: "Hora",
  today: "Hoy",
  tomorrow: "Mañana",
  taskListTitle: "Programados",
  emptyTasks: "No hay recordatorios programados",
  deleteTask: "Eliminar recordatorio",
  editTask: "Editar recordatorio",
  editSave: "Guardar",
  editCancel: "Cancelar",
  editErrEmpty: "El contenido no puede estar vacío",
  editErrFailed: "Error al editar: {message}",
  editErrNotAccepted: "El comando no fue aceptado",
  editErrCommandFailed: "El comando falló",
  steerTask: "Enviar ahora",
  steerAlreadySent: "Enviado",
  steerUnconfirmed: "Entrega sin confirmar; el recordatorio se conserva, puedes reintentarlo",
  steerRetry: "Reintentar",
  pauseTask: "Pausar recordatorio",
  resumeTask: "Reanudar recordatorio",
  pausedLabel: "En pausa",
  pauseUnsupportedKind: "Solo se pueden pausar los recordatorios del tipo «esperar N minutos» (after)",
  panelCount: "{n} recordatorios programados",
  countdownLeft: "quedan",
  dueAnyMoment: "Envío inminente",
  progressElapsed: "{percent} % transcurrido, ",
  sending: "Enviando…",
  statusUnconfirmed: "{n} sin confirmar",
  confirmAdd: "Añadir · enviar a las {time}",
  confirmAddNoTime: "Elige una hora de envío",
  promptFromDraft: "Se usará el borrador del cuadro de texto como contenido del recordatorio",
  errPromptEmpty: "Primero escribe algo en el cuadro de texto",
  errPromptTooLong: "El contenido del recordatorio no puede superar {maxChars} caracteres",
  errTimePast: "Elige una hora futura",
  errCreateFailed: "Error al crear: {message}",
  errDeleteFailed: "Error al eliminar: {message}",
  errNoSession: "No hay ninguna sesión activa",
  errNotAcceptedStashed: "El comando no fue aceptado; se guardó localmente",
  presenceBadgeAria: "{n} recordatorio(s) programado(s), siguiente a las {time}",
  presenceOverdueAria: "{n} recordatorio(s) programado(s) vencido(s), esperando para enviarse",
  presenceTooltip: "Siguiente a las {time} · {n} tarea(s)",
  presenceOverdueTooltip: "Vencido · {n} tarea(s) (se envía cuando la sesión esté inactiva)",
  presencePausedAria: "{n} recordatorio(s) en pausa",
  presencePausedTooltip: "En pausa · {n} tarea(s)",
  hoverScheduleStatus: "{n} recordatorio(s) programado(s), siguiente a las {time}",
  hoverScheduleOverdue: "{n} recordatorio(s) programado(s) vencido(s), esperando para enviarse",
  hoverSchedulePaused: "{n} recordatorio(s) en pausa",
  facetScheduled: "Programados",
  relMinutes: "en {m} min",
  relHours: "en {h} h",
  relTomorrow: "Mañana {time}",
  relDate: "{date} {time}",
  relClock: "{time}",
  attachmentImage: "Imagen del recordatorio",
  attachmentFile: "Archivo del recordatorio {name}",
  attachmentPendingSend: "Disponible tras el envío",
  attachmentUnavailable: "Imagen no disponible",
  attachmentMore: "{n} adjunto(s) más sin mostrar",
  bubbleMarkerLabel: "Marca de mensaje programado",
  bubbleMarkerHint: "Añade una marca de reloj a los mensajes enviados por /later. left la muestra junto a la burbuja, meta añade una línea pequeña encima y hover solo aparece al pasar el cursor sobre la fila; desactivada no altera el renderizado oficial. Solo está disponible en el kernel 0.2.1 o posterior.",
  bubbleMarkerOption_off: "Desactivada",
  presenceLabel: "Estado en la barra lateral",
  presenceHint: "Controla la marca de programación en las filas de sesión de la barra lateral y la línea de programación de la tarjeta de sesión. Desactivada, ninguna de las dos aparece y la presentación oficial queda intacta; los recordatorios se siguen creando y disparando, la lista de pendientes y el panel no se ven afectados. Se aplica al guardar.",
  presenceOption_sidebarAndHover: "Mostrar (con tarjeta)",
  presenceOption_off: "Desactivada",
  bubbleMarkerOption_left: "Junto a la burbuja",
  bubbleMarkerOption_meta: "Encima de la burbuja",
  bubbleMarkerOption_hover: "Al pasar el cursor",
  laterMarkerAria: "Mensaje programado, entregado {time}",
  laterMarkerTooltip: "Programado · entregado {time}",
  laterMarkerTooltipBatch: "Programado · entregado {time} · {count} combinados",
  laterMarkerMeta: "Programado · {time}",
  actionCopy: "Copiar",
  actionCopied: "Copiado",
  clockMd: "{d}/{m}",
  clockYmd: "{d}/{m}/{y}",
  relPhraseOverdue: "vencido",
  relPhraseSoon: "se enviará pronto",
  relPhraseMinutes: "en ~{m} min",
  relPhraseHours: "en ~{h} h",
  relPhraseHoursMinutes: "en ~{h} h {m} min",
  relPhraseDays: "en ~{d} días"
};
var ui_es_default = dict2;

// src/client/locales/ui.fr.ts
var dict3 = {
  buttonSchedule: "Programmer l’envoi",
  panelTitle: "Rappels programmés",
  reminderRowTitle: "Rappel programmé",
  close: "Fermer",
  quickGroupLabel: "Options rapides d’heure",
  quick10m: "Dans 10 minutes",
  quick1h: "Dans 1 heure",
  quickSmart: "Heures de travail",
  quickCustom: "Personnalisé…",
  dateLabel: "Date",
  timeLabel: "Heure",
  today: "Aujourd’hui",
  tomorrow: "Demain",
  taskListTitle: "Programmés",
  emptyTasks: "Aucun rappel programmé",
  deleteTask: "Supprimer le rappel",
  editTask: "Modifier le rappel",
  editSave: "Enregistrer",
  editCancel: "Annuler",
  editErrEmpty: "Le contenu ne peut pas être vide",
  editErrFailed: "Échec de la modification : {message}",
  editErrNotAccepted: "La commande n’a pas été acceptée",
  editErrCommandFailed: "La commande a échoué",
  steerTask: "Envoyer maintenant",
  steerAlreadySent: "Envoyé",
  steerUnconfirmed: "Livraison non confirmée — le rappel est conservé, vous pouvez réessayer",
  steerRetry: "Réessayer",
  pauseTask: "Mettre le rappel en pause",
  resumeTask: "Reprendre le rappel",
  pausedLabel: "En pause",
  pauseUnsupportedKind: "Seuls les rappels de type « attendre N minutes » (after) peuvent être mis en pause",
  panelCount: "{n} rappels programmés",
  countdownLeft: "reste",
  dueAnyMoment: "Envoi imminent",
  progressElapsed: "{percent} % écoulé, ",
  sending: "Envoi…",
  statusUnconfirmed: "{n} non confirmé(s)",
  confirmAdd: "Ajouter · envoi à {time}",
  confirmAddNoTime: "Choisir une heure d’envoi",
  promptFromDraft: "Le brouillon du champ de saisie servira de contenu au rappel",
  errPromptEmpty: "Saisissez d’abord quelque chose dans le champ",
  errPromptTooLong: "Le contenu du rappel ne peut pas dépasser {maxChars} caractères",
  errTimePast: "Choisissez une heure future",
  errCreateFailed: "Échec de la création : {message}",
  errDeleteFailed: "Échec de la suppression : {message}",
  errNoSession: "Aucune session active",
  errNotAcceptedStashed: "La commande n’a pas été acceptée ; enregistrée localement",
  presenceBadgeAria: "{n} rappel(s) programmé(s), prochain à {time}",
  presenceOverdueAria: "{n} rappel(s) programmé(s) échu(s), en attente d’envoi",
  presenceTooltip: "Prochain à {time} · {n} tâche(s)",
  presenceOverdueTooltip: "Échu · {n} tâche(s) (envoi dès que la session est inactive)",
  presencePausedAria: "{n} rappel(s) en pause",
  presencePausedTooltip: "En pause · {n} tâche(s)",
  hoverScheduleStatus: "{n} rappel(s) programmé(s), prochain à {time}",
  hoverScheduleOverdue: "{n} rappel(s) programmé(s) échu(s), en attente d’envoi",
  hoverSchedulePaused: "{n} rappel(s) en pause",
  facetScheduled: "Programmés",
  relMinutes: "dans {m} min",
  relHours: "dans {h} h",
  relTomorrow: "Demain {time}",
  relDate: "{date} {time}",
  relClock: "{time}",
  attachmentImage: "Image du rappel",
  attachmentFile: "Fichier du rappel {name}",
  attachmentPendingSend: "Disponible après l’envoi",
  attachmentUnavailable: "Image indisponible",
  attachmentMore: "{n} pièce(s) jointe(s) de plus non affichée(s)",
  bubbleMarkerLabel: "Marqueur de message programmé",
  bubbleMarkerHint: "Ajoute un marqueur horloge aux messages envoyés par /later. left l’affiche à côté de la bulle, meta ajoute une petite ligne au-dessus, hover ne l’affiche qu’au survol de la ligne ; désactivé, le rendu officiel reste inchangé. Disponible uniquement à partir du noyau 0.2.1.",
  bubbleMarkerOption_off: "Désactivé",
  presenceLabel: "État dans la barre latérale",
  presenceHint: "Contrôle la marque de programmation sur les lignes de session de la barre latérale et la ligne de programmation de la carte de session. Désactivé, aucune des deux n’apparaît et le rendu officiel reste inchangé ; les rappels continuent d’être créés et déclenchés, la liste d’attente et le panneau ne sont pas affectés. S’applique immédiatement après l’enregistrement.",
  presenceOption_sidebarAndHover: "Afficher (avec carte)",
  presenceOption_off: "Désactivé",
  bubbleMarkerOption_left: "À côté de la bulle",
  bubbleMarkerOption_meta: "Au-dessus de la bulle",
  bubbleMarkerOption_hover: "Au survol",
  laterMarkerAria: "Message programmé, livré à {time}",
  laterMarkerTooltip: "Programmé · livré à {time}",
  laterMarkerTooltipBatch: "Programmé · livré à {time} · {count} regroupés",
  laterMarkerMeta: "Programmé · {time}",
  actionCopy: "Copier",
  actionCopied: "Copié",
  clockMd: "{d}/{m}",
  clockYmd: "{d}/{m}/{y}",
  relPhraseOverdue: "en retard",
  relPhraseSoon: "envoi imminent",
  relPhraseMinutes: "dans ~{m} min",
  relPhraseHours: "dans ~{h} h",
  relPhraseHoursMinutes: "dans ~{h} h {m} min",
  relPhraseDays: "dans ~{d} jours"
};
var ui_fr_default = dict3;

// src/client/locales/ui.de.ts
var dict4 = {
  buttonSchedule: "Senden planen",
  panelTitle: "Geplante Erinnerungen",
  reminderRowTitle: "Geplante Erinnerung",
  close: "Schließen",
  quickGroupLabel: "Schnellauswahl der Uhrzeit",
  quick10m: "In 10 Minuten",
  quick1h: "In 1 Stunde",
  quickSmart: "Arbeitszeit",
  quickCustom: "Benutzerdefiniert…",
  dateLabel: "Datum",
  timeLabel: "Uhrzeit",
  today: "Heute",
  tomorrow: "Morgen",
  taskListTitle: "Geplant",
  emptyTasks: "Keine geplanten Erinnerungen",
  deleteTask: "Erinnerung löschen",
  editTask: "Erinnerung bearbeiten",
  editSave: "Speichern",
  editCancel: "Abbrechen",
  editErrEmpty: "Der Inhalt darf nicht leer sein",
  editErrFailed: "Bearbeiten fehlgeschlagen: {message}",
  editErrNotAccepted: "Befehl wurde nicht angenommen",
  editErrCommandFailed: "Befehl fehlgeschlagen",
  steerTask: "Jetzt senden",
  steerAlreadySent: "Gesendet",
  steerUnconfirmed: "Zustellung unbestätigt — Erinnerung bleibt erhalten, du kannst es erneut versuchen",
  steerRetry: "Wiederholen",
  pauseTask: "Erinnerung pausieren",
  resumeTask: "Erinnerung fortsetzen",
  pausedLabel: "Pausiert",
  pauseUnsupportedKind: "Pausieren ist nur bei Erinnerungen vom Typ „in N Minuten“ (after) möglich",
  panelCount: "{n} geplante Erinnerungen",
  countdownLeft: "noch",
  dueAnyMoment: "Wird gleich gesendet",
  progressElapsed: "{percent} % vergangen, ",
  sending: "Wird gesendet…",
  statusUnconfirmed: "{n} unbestätigt",
  confirmAdd: "Hinzufügen · senden um {time}",
  confirmAddNoTime: "Sendezeit wählen",
  promptFromDraft: "Der Inhalt des Eingabefelds wird als Erinnerungstext verwendet",
  errPromptEmpty: "Bitte zuerst etwas in das Eingabefeld schreiben",
  errPromptTooLong: "Der Erinnerungstext darf höchstens {maxChars} Zeichen lang sein",
  errTimePast: "Bitte eine zukünftige Zeit wählen",
  errCreateFailed: "Erstellen fehlgeschlagen: {message}",
  errDeleteFailed: "Löschen fehlgeschlagen: {message}",
  errNoSession: "Keine aktive Sitzung",
  errNotAcceptedStashed: "Befehl wurde nicht angenommen; lokal gespeichert",
  presenceBadgeAria: "{n} geplante Erinnerung(en), nächste um {time}",
  presenceOverdueAria: "{n} geplante Erinnerung(en) überfällig, warten auf Zustellung",
  presenceTooltip: "Nächste um {time} · {n} Aufgabe(n)",
  presenceOverdueTooltip: "Überfällig · {n} Aufgabe(n) (wird gesendet, wenn die Sitzung inaktiv ist)",
  presencePausedAria: "{n} pausierte Erinnerung(en)",
  presencePausedTooltip: "Pausiert · {n} Aufgabe(n)",
  hoverScheduleStatus: "{n} geplante Erinnerung(en), nächste um {time}",
  hoverScheduleOverdue: "{n} geplante Erinnerung(en) überfällig, warten auf Zustellung",
  hoverSchedulePaused: "{n} pausierte Erinnerung(en)",
  facetScheduled: "Geplant",
  relMinutes: "in {m} Min.",
  relHours: "in {h} Std.",
  relTomorrow: "Morgen {time}",
  relDate: "{date} {time}",
  relClock: "{time}",
  attachmentImage: "Bild der Erinnerung",
  attachmentFile: "Datei der Erinnerung {name}",
  attachmentPendingSend: "Nach dem Senden verfügbar",
  attachmentUnavailable: "Bild nicht verfügbar",
  attachmentMore: "{n} weitere Anhänge nicht aufgeführt",
  bubbleMarkerLabel: "Markierung für geplante Nachrichten",
  bubbleMarkerHint: "Setzt eine Uhr-Markierung an Nachrichten, die /later zustellt. left zeigt sie neben der Blase, meta fügt eine kleine Zeile darüber hinzu, hover erscheint nur beim Überfahren der Zeile; aus bleibt die offizielle Darstellung unverändert. Nur mit Kernel 0.2.1 und neuer verfügbar.",
  bubbleMarkerOption_off: "Aus",
  presenceLabel: "Status in der Seitenleiste",
  presenceHint: "Steuert die Termin-Markierung an Sitzungszeilen der Seitenleiste und die eine Terminzeile in der Sitzungs-Karte. Ausgeschaltet erscheinen beide nicht mehr, die offizielle Darstellung bleibt unverändert; Erinnerungen werden weiterhin erstellt und ausgelöst, Warteliste und Panel sind nicht betroffen. Wirkt sofort nach dem Speichern.",
  presenceOption_sidebarAndHover: "Anzeigen (mit Karte)",
  presenceOption_off: "Aus",
  bubbleMarkerOption_left: "Neben der Blase",
  bubbleMarkerOption_meta: "Über der Blase",
  bubbleMarkerOption_hover: "Beim Überfahren",
  laterMarkerAria: "Geplante Nachricht, zugestellt um {time}",
  laterMarkerTooltip: "Geplant · zugestellt um {time}",
  laterMarkerTooltipBatch: "Geplant · zugestellt um {time} · {count} zusammengefasst",
  laterMarkerMeta: "Geplant · {time}",
  actionCopy: "Kopieren",
  actionCopied: "Kopiert",
  clockMd: "{d}.{m}.",
  clockYmd: "{d}.{m}.{y}",
  relPhraseOverdue: "überfällig",
  relPhraseSoon: "wird gleich gesendet",
  relPhraseMinutes: "in ~{m} Min.",
  relPhraseHours: "in ~{h} Std.",
  relPhraseHoursMinutes: "in ~{h} Std. {m} Min.",
  relPhraseDays: "in ~{d} Tagen"
};
var ui_de_default = dict4;

// src/client/locales/ui.ru.ts
var dict5 = {
  buttonSchedule: "Отложенная отправка",
  panelTitle: "Запланированные напоминания",
  reminderRowTitle: "Запланированное напоминание",
  close: "Закрыть",
  quickGroupLabel: "Быстрый выбор времени",
  quick10m: "Через 10 минут",
  quick1h: "Через 1 час",
  quickSmart: "Рабочие часы",
  quickCustom: "Другое…",
  dateLabel: "Дата",
  timeLabel: "Время",
  today: "Сегодня",
  tomorrow: "Завтра",
  taskListTitle: "Запланировано",
  emptyTasks: "Запланированных напоминаний нет",
  deleteTask: "Удалить напоминание",
  editTask: "Изменить напоминание",
  editSave: "Сохранить",
  editCancel: "Отмена",
  editErrEmpty: "Содержимое не может быть пустым",
  editErrFailed: "Не удалось изменить: {message}",
  editErrNotAccepted: "Команда не была принята",
  editErrCommandFailed: "Команда завершилась ошибкой",
  steerTask: "Отправить сейчас",
  steerAlreadySent: "Отправлено",
  steerUnconfirmed: "Доставка не подтверждена — напоминание сохранено, можно повторить попытку",
  steerRetry: "Повторить",
  pauseTask: "Приостановить напоминание",
  resumeTask: "Возобновить напоминание",
  pausedLabel: "Приостановлено",
  pauseUnsupportedKind: "Приостанавливать можно только напоминания вида «через N минут» (after)",
  panelCount: "Запланированных напоминаний: {n}",
  countdownLeft: "осталось",
  dueAnyMoment: "Скоро отправка",
  progressElapsed: "прошло {percent} %, ",
  sending: "Отправка…",
  statusUnconfirmed: "Не подтверждено: {n}",
  confirmAdd: "Добавить · отправить в {time}",
  confirmAddNoTime: "Выберите время отправки",
  promptFromDraft: "Содержимое поля ввода будет использовано как текст напоминания",
  errPromptEmpty: "Сначала введите текст в поле ввода",
  errPromptTooLong: "Текст напоминания не может превышать {maxChars} символов",
  errTimePast: "Выберите время в будущем",
  errCreateFailed: "Не удалось создать: {message}",
  errDeleteFailed: "Не удалось удалить: {message}",
  errNoSession: "Нет активной сессии",
  errNotAcceptedStashed: "Команда не была принята; сохранено локально",
  presenceBadgeAria: "Запланированных напоминаний: {n}, следующее в {time}",
  presenceOverdueAria: "Просрочено запланированных напоминаний: {n}, ожидают отправки",
  presenceTooltip: "Следующее в {time} · задач: {n}",
  presenceOverdueTooltip: "Просрочено · задач: {n} (отправка при простое сессии)",
  presencePausedAria: "Приостановленных напоминаний: {n}",
  presencePausedTooltip: "Приостановлено · задач: {n}",
  hoverScheduleStatus: "Запланированных напоминаний: {n}, следующее в {time}",
  hoverScheduleOverdue: "Просрочено запланированных напоминаний: {n}, ожидают отправки",
  hoverSchedulePaused: "Приостановленных напоминаний: {n}",
  facetScheduled: "Запланировано",
  relMinutes: "через {m} мин",
  relHours: "через {h} ч",
  relTomorrow: "Завтра в {time}",
  relDate: "{date} {time}",
  relClock: "{time}",
  attachmentImage: "Изображение напоминания",
  attachmentFile: "Файл напоминания {name}",
  attachmentPendingSend: "Доступно после отправки",
  attachmentUnavailable: "Изображение недоступно",
  attachmentMore: "Ещё вложений: {n} (не показаны)",
  bubbleMarkerLabel: "Отметка запланированного сообщения",
  bubbleMarkerHint: "Добавляет отметку с часами к сообщениям, отправленным через /later. left показывает её рядом с пузырём, meta добавляет небольшую строку над пузырём, hover показывается только при наведении на строку; если выключено, отрисовка остаётся официальной. Работает только на ядре 0.2.1 и новее.",
  bubbleMarkerOption_off: "Выключено",
  presenceLabel: "Статус в боковой панели",
  presenceHint: "Управляет отметкой о запланированных напоминаниях в строках сессий боковой панели и строкой о напоминании в карточке сессии. Если выключено, ни то, ни другое не отображается, официальный вид остаётся неизменным; напоминания по-прежнему создаются и срабатывают, список ожидающих и панель не затрагиваются. Применяется сразу после сохранения.",
  presenceOption_sidebarAndHover: "Показывать (с карточкой)",
  presenceOption_off: "Выключено",
  bubbleMarkerOption_left: "Слева от пузыря",
  bubbleMarkerOption_meta: "Над пузырём",
  bubbleMarkerOption_hover: "При наведении",
  laterMarkerAria: "Запланированное сообщение, доставлено {time}",
  laterMarkerTooltip: "Запланировано · доставлено {time}",
  laterMarkerTooltipBatch: "Запланировано · доставлено {time} · объединено: {count}",
  laterMarkerMeta: "Запланировано · {time}",
  actionCopy: "Копировать",
  actionCopied: "Скопировано",
  clockMd: "{d}.{m}",
  clockYmd: "{d}.{m}.{y}",
  relPhraseOverdue: "просрочено",
  relPhraseSoon: "скоро отправка",
  relPhraseMinutes: "через ~{m} мин",
  relPhraseHours: "через ~{h} ч",
  relPhraseHoursMinutes: "через ~{h} ч {m} мин",
  relPhraseDays: "через ~{d} дн."
};
var ui_ru_default = dict5;

// src/client/locales/ui.pt.ts
var dict6 = {
  buttonSchedule: "Programar envio",
  panelTitle: "Lembretes agendados",
  reminderRowTitle: "Lembrete agendado",
  close: "Fechar",
  quickGroupLabel: "Opções rápidas de hora",
  quick10m: "Em 10 minutos",
  quick1h: "Em 1 hora",
  quickSmart: "Horário de trabalho",
  quickCustom: "Personalizado…",
  dateLabel: "Data",
  timeLabel: "Hora",
  today: "Hoje",
  tomorrow: "Amanhã",
  taskListTitle: "Agendados",
  emptyTasks: "Nenhum lembrete agendado",
  deleteTask: "Excluir lembrete",
  editTask: "Editar lembrete",
  editSave: "Salvar",
  editCancel: "Cancelar",
  editErrEmpty: "O conteúdo não pode ficar vazio",
  editErrFailed: "Falha ao editar: {message}",
  editErrNotAccepted: "O comando não foi aceito",
  editErrCommandFailed: "O comando falhou",
  steerTask: "Enviar agora",
  steerAlreadySent: "Enviado",
  steerUnconfirmed: "Entrega não confirmada — o lembrete foi mantido, você pode tentar de novo",
  steerRetry: "Tentar de novo",
  pauseTask: "Pausar lembrete",
  resumeTask: "Retomar lembrete",
  pausedLabel: "Pausado",
  pauseUnsupportedKind: "Só lembrete do tipo “esperar N minutos” (after) pode ser pausado",
  panelCount: "{n} lembretes agendados",
  countdownLeft: "faltam",
  dueAnyMoment: "Enviando em breve",
  progressElapsed: "{percent}% decorrido, ",
  sending: "Enviando…",
  statusUnconfirmed: "{n} não confirmado(s)",
  confirmAdd: "Adicionar · enviar às {time}",
  confirmAddNoTime: "Escolha um horário de envio",
  promptFromDraft: "O rascunho do campo de texto será usado como conteúdo do lembrete",
  errPromptEmpty: "Digite algo no campo de texto primeiro",
  errPromptTooLong: "O conteúdo do lembrete não pode passar de {maxChars} caracteres",
  errTimePast: "Escolha um horário futuro",
  errCreateFailed: "Falha ao criar: {message}",
  errDeleteFailed: "Falha ao excluir: {message}",
  errNoSession: "Nenhuma sessão ativa",
  errNotAcceptedStashed: "O comando não foi aceito; salvo localmente",
  presenceBadgeAria: "{n} lembrete(s) agendado(s), próximo às {time}",
  presenceOverdueAria: "{n} lembrete(s) agendado(s) vencido(s), aguardando envio",
  presenceTooltip: "Próximo às {time} · {n} tarefa(s)",
  presenceOverdueTooltip: "Vencido · {n} tarefa(s) (envia quando a sessão fica ociosa)",
  presencePausedAria: "{n} lembrete(s) pausado(s)",
  presencePausedTooltip: "Pausado · {n} tarefa(s)",
  hoverScheduleStatus: "{n} lembrete(s) agendado(s), próximo às {time}",
  hoverScheduleOverdue: "{n} lembrete(s) agendado(s) vencido(s), aguardando envio",
  hoverSchedulePaused: "{n} lembrete(s) pausado(s)",
  facetScheduled: "Agendados",
  relMinutes: "em {m} min",
  relHours: "em {h} h",
  relTomorrow: "Amanhã {time}",
  relDate: "{date} {time}",
  relClock: "{time}",
  attachmentImage: "Imagem do lembrete",
  attachmentFile: "Arquivo do lembrete {name}",
  attachmentPendingSend: "Disponível após o envio",
  attachmentUnavailable: "Imagem indisponível",
  attachmentMore: "Mais {n} anexo(s) não listado(s)",
  bubbleMarkerLabel: "Marcador de mensagem agendada",
  bubbleMarkerHint: "Adiciona um marcador de relógio às mensagens entregues por /later. left o mostra ao lado do balão, meta acrescenta uma linha pequena acima e hover só aparece ao passar o cursor na linha; desligado, a renderização oficial fica intacta. Disponível apenas no kernel 0.2.1 ou mais recente.",
  bubbleMarkerOption_off: "Desligado",
  presenceLabel: "Estado na barra lateral",
  presenceHint: "Controla a marca de agendamento nas linhas de sessão da barra lateral e a linha de agendamento no cartão da sessão. Desligado, nenhuma das duas aparece e a apresentação oficial fica intacta; os lembretes continuam sendo criados e disparados, a lista de pendentes e o painel não são afetados. Aplica-se ao guardar.",
  presenceOption_sidebarAndHover: "Mostrar (com cartão)",
  presenceOption_off: "Desligado",
  bubbleMarkerOption_left: "Ao lado do balão",
  bubbleMarkerOption_meta: "Acima do balão",
  bubbleMarkerOption_hover: "Ao passar o cursor",
  laterMarkerAria: "Mensagem agendada, entregue às {time}",
  laterMarkerTooltip: "Agendada · entregue às {time}",
  laterMarkerTooltipBatch: "Agendada · entregue às {time} · {count} agrupadas",
  laterMarkerMeta: "Agendada · {time}",
  actionCopy: "Copiar",
  actionCopied: "Copiado",
  clockMd: "{d}/{m}",
  clockYmd: "{d}/{m}/{y}",
  relPhraseOverdue: "atrasado",
  relPhraseSoon: "envio em breve",
  relPhraseMinutes: "em ~{m} min",
  relPhraseHours: "em ~{h} h",
  relPhraseHoursMinutes: "em ~{h} h {m} min",
  relPhraseDays: "em ~{d} dias"
};
var ui_pt_default = dict6;

// src/client/locales/ui.ts
var zh = {
  /** 输入框按钮 tooltip */
  buttonSchedule: "定时发送",
  /** 面板标题 */
  panelTitle: "定时提醒",
  /** 到点提醒唤醒行的标题（issue #19 问题二：`定时提醒 · HH:MM · 内容`） */
  reminderRowTitle: "定时提醒",
  /** 关闭面板 */
  close: "关闭",
  /** 快捷选项组的无障碍名（不是面板标题：dialog 已有名字，组再叫同一个会读出回声） */
  quickGroupLabel: "快捷时间选项",
  /** 快捷选项 */
  quick10m: "10分钟后",
  quick1h: "1小时后",
  quickSmart: "工作时间",
  quickCustom: "自定义…",
  /** 自定义输入 */
  dateLabel: "日期",
  timeLabel: "时间",
  today: "今天",
  tomorrow: "明天",
  /** 任务列表 */
  taskListTitle: "已设定",
  emptyTasks: "暂无定时任务",
  deleteTask: "删除提醒",
  /** 编辑提醒内容（dock 行内） */
  editTask: "编辑提醒",
  editSave: "保存",
  editCancel: "取消",
  editErrEmpty: "内容不能为空",
  editErrFailed: "修改失败：{message}",
  editErrNotAccepted: "命令未被受理",
  editErrCommandFailed: "命令失败",
  /** 主动插话发送：立即把提醒内容推给 agent（QueueDock「插话发送」语义） */
  steerTask: "插话发送",
  steerAlreadySent: "已插话",
  /** 投递未确认（宿主保留条目，可重试） */
  steerUnconfirmed: "投递未确认，提醒已保留，可重试",
  steerRetry: "重试",
  /** 暂停 / 恢复（仅 after；原地冻结进度条） */
  pauseTask: "暂停提醒",
  resumeTask: "恢复提醒",
  pausedLabel: "已暂停",
  pauseUnsupportedKind: "仅支持暂停「再等 N 分钟」类提醒",
  /** dock 折叠头计数（QueueDock「N 条排队消息」样式） */
  panelCount: "{n} 条定时提醒",
  /** 精准倒计时（dock 行 + 折叠头） */
  countdownLeft: "剩",
  dueAnyMoment: "即将发送",
  /** 进度条 aria-valuetext 前段：已过百分比（后接倒计时/状态人话） */
  progressElapsed: "已过 {percent}%，",
  /** 状态 */
  sending: "正在发送…",
  /** dock 折叠头的状态摘要（issue #31：收起时也要播报「未确认」） */
  statusUnconfirmed: "{n} 条未确认",
  /** 确认按钮 */
  confirmAdd: "加入 · {time} 发送",
  confirmAddNoTime: "选择发送时间",
  /** 提示 */
  promptFromDraft: "将以输入框内容作为提醒内容",
  /** 错误提示 */
  errPromptEmpty: "请先在输入框输入内容",
  /**
   * issue #141：上限数字必须是**校验当场**的 `promptLimits.maxChars`，不是写死的
   * 「1000」——旧文案写死默认值，把上限放开到 10000 后，12000 字的内容被告知
   * 「不能超过 1000 字符」，与实际执行的限制自相矛盾。
   *
   * 与 #125（`5d147c6`）的取舍关系——那条给宿主工具描述 `paramPromptDesc`
   * （宿主 `src/locales/host.ts`）选了「说明式、不插值」，这里选**插值**，两处不同是
   * 因为数字的取值时机不同：
   *  - 工具描述在**插件注册时**生成。hydrate 会话在设置注入回调之前就注册，
   *    插值会把注册瞬间的旧值冻进描述里——#125 修的正就是这个；
   *  - 本条是**运行时**文案：`SchedPanel.handleConfirm` 点击当次读出的 `maxChars`
   *    同时喂给 `text.length > maxChars` 校验与这里的 `{maxChars}` 插值，
   *    同源同瞬间，不可能漂移。宿主 `user-tools.ts` 的 `validatePrompt` 运行时
   *    错误同样插真实上限值，本条与之对齐。
   *
   * 所以 #125 定下的规则是「静态说明不写死上限数字；运行时错误文案给出实际值」，
   * 不是「任何文案都不许出现数字」。⚠️ 别据此把数字插回 `paramPromptDesc`。
   */
  errPromptTooLong: "提醒内容不能超过 {maxChars} 字符",
  errTimePast: "请选择未来的时间",
  errCreateFailed: "创建失败：{message}",
  errDeleteFailed: "删除失败：{message}",
  /** 客户端本地错误（hook 抛令牌，UI 按当前语言翻译） */
  errNoSession: "当前无会话",
  errNotAcceptedStashed: "命令未被受理，已暂存本地",
  /** 侧栏会话行「定时状态」badge（docs/ui/09） */
  presenceBadgeAria: "有 {n} 条定时提醒，下次 {time}",
  presenceOverdueAria: "有 {n} 条定时提醒待发送，正在等待当前长轮次或会话空闲",
  presenceTooltip: "下次 {time} · {n} 条任务",
  presenceOverdueTooltip: "待发送 · {n} 条任务（等待当前长轮次或会话空闲）",
  /** 全部任务都处于暂停：没有排定的触发时刻，故不显示"下次"或"已到期"。 */
  presencePausedAria: "有 {n} 条定时提醒已暂停",
  presencePausedTooltip: "已暂停 · {n} 条任务",
  /** 悬浮卡片状态区追加行（与宿主 hoverStatus 同构，纯追加不改写既有状态） */
  hoverScheduleStatus: "有 {n} 条定时提醒，下次 {time}",
  hoverScheduleOverdue: "有 {n} 条定时提醒待发送，正在等待当前长轮次或会话空闲",
  hoverSchedulePaused: "有 {n} 条定时提醒已暂停",
  /**
   * 折叠分组徽标（facet）里「定时任务」这个词（issue #36）。
   *
   * 措辞与 dsh-group-status 过渡基线（其 `status.scheduled`）**逐字一致**：迁移的验收
   * 标准是注册前后徽标文案不变，这里换措辞就等于单方面改基线。
   * 完整句子由 `laterScheduleFacetLabel` 拼：`${count} ${facetScheduled}`。
   */
  facetScheduled: "定时任务",
  relMinutes: "{m} 分后",
  relHours: "{h} 小时后",
  relTomorrow: "明天 {time}",
  relDate: "{date} {time}",
  relClock: "{time}",
  /** 附件带 a11y（#38）：措辞结构对齐宿主 `queue.image` / `queue.file`，但把「排队」换成「提醒」。 */
  attachmentImage: "提醒图片",
  attachmentFile: "提醒文件 {name}",
  attachmentPendingSend: "发送后可见",
  attachmentUnavailable: "图片不可用",
  attachmentMore: "另有 {n} 个附件未列出",
  /** 定时消息气泡标记（issue #112）：设置项与四种档位。 */
  bubbleMarkerLabel: "定时消息标记",
  bubbleMarkerHint: "在 /later 到点送出的消息上加一个时钟标记。left 在气泡左侧常显，meta 在气泡上方加一行小字，hover 只在悬停消息行时出现；关闭后不接管渲染，与官方原样一致。标记只在 0.2.1 及以上的内核生效。",
  bubbleMarkerOption_off: "关闭",
  bubbleMarkerOption_left: "气泡左侧",
  bubbleMarkerOption_meta: "气泡上方",
  bubbleMarkerOption_hover: "悬停显示",
  /** 侧栏状态装饰的开关（issue #193）：只有两端，中间那档要等 #153 拍板。 */
  presenceLabel: "侧栏状态显示",
  presenceHint: "控制侧栏会话行上的定时状态标记，以及会话悬停卡里那一行定时信息。关闭后这两处都不再出现，宿主原本的显示保持不变；定时提醒照常创建与触发，待发送列表与面板不受影响。保存后立即生效。",
  presenceOption_sidebarAndHover: "显示（含悬停卡）",
  presenceOption_off: "关闭",
  /** 标记的 a11y 文案与 tooltip（{time} 是送达时刻）。 */
  laterMarkerAria: "定时发送的消息，{time} 送达",
  laterMarkerTooltip: "定时发送 · {time} 送达",
  laterMarkerTooltipBatch: "定时发送 · {time} 送达 · {count} 条合并",
  laterMarkerMeta: "定时发送 · {time}",
  /** 复刻操作行的文案（与官方 chat 的 copy/copied 同义）。 */
  actionCopy: "复制",
  actionCopied: "已复制",
  /** 复刻官方 formatMessageClock 的两段格式（仅同年/跨年用得到）。 */
  clockMd: "{m}月{d}日",
  clockYmd: "{y}年{m}月{d}日",
  /** 相对时间措辞：`formatRelative` 从这里取（client 侧独立于宿主字典）。 */
  relPhraseOverdue: "待发送",
  relPhraseSoon: "即将发送",
  relPhraseMinutes: "约 {m} 分钟后",
  relPhraseHours: "约 {h} 小时后",
  relPhraseHoursMinutes: "约 {h} 小时 {m} 分后",
  relPhraseDays: "约 {d} 天后"
};
var en = {
  buttonSchedule: "Schedule send",
  panelTitle: "Scheduled reminders",
  reminderRowTitle: "Scheduled reminder",
  close: "Close",
  quickGroupLabel: "Quick time options",
  quick10m: "In 10 minutes",
  quick1h: "In 1 hour",
  quickSmart: "Work hours",
  quickCustom: "Custom…",
  dateLabel: "Date",
  timeLabel: "Time",
  today: "Today",
  tomorrow: "Tomorrow",
  taskListTitle: "Scheduled",
  emptyTasks: "No scheduled reminders",
  deleteTask: "Delete reminder",
  editTask: "Edit reminder",
  editSave: "Save",
  editCancel: "Cancel",
  editErrEmpty: "Reminder content cannot be empty",
  editErrFailed: "Edit failed: {message}",
  editErrNotAccepted: "Command was not accepted",
  editErrCommandFailed: "Command failed",
  steerTask: "Send now",
  steerAlreadySent: "Steered",
  /** Delivery unconfirmed (host kept the item; retryable) */
  steerUnconfirmed: "Delivery unconfirmed — reminder kept, you can retry",
  steerRetry: "Retry",
  pauseTask: "Pause reminder",
  resumeTask: "Resume reminder",
  pausedLabel: "Paused",
  pauseUnsupportedKind: 'Only "wait N minutes" (after) reminders can be paused',
  panelCount: "{n} scheduled reminders",
  countdownLeft: "in",
  dueAnyMoment: "Sending soon",
  progressElapsed: "{percent}% elapsed, ",
  sending: "Sending…",
  /** dock collapsed-header status summary (issue #31) */
  statusUnconfirmed: "{n} unconfirmed",
  confirmAdd: "Add · send at {time}",
  confirmAddNoTime: "Pick a send time",
  promptFromDraft: "The composer draft will be used as the reminder content",
  errPromptEmpty: "Type something in the composer first",
  // {maxChars} 由面板在校验当场插值，取舍与防回退说明见 zh 段同名键上方注释（issue #141）。
  errPromptTooLong: "Reminder content cannot exceed {maxChars} characters",
  errTimePast: "Pick a future time",
  errCreateFailed: "Create failed: {message}",
  errDeleteFailed: "Delete failed: {message}",
  errNoSession: "No active session",
  errNotAcceptedStashed: "Command was not accepted; saved locally",
  presenceBadgeAria: "{n} scheduled reminder(s), next at {time}",
  presenceOverdueAria: "{n} scheduled reminder(s) waiting to send while the current long turn is running or the session is idle",
  presenceTooltip: "Next at {time} · {n} task(s)",
  presenceOverdueTooltip: "Waiting · {n} task(s) (waiting for the current long turn or an idle session)",
  presencePausedAria: "{n} paused reminder(s)",
  presencePausedTooltip: "Paused · {n} task(s)",
  hoverScheduleStatus: "{n} scheduled reminder(s), next {time}",
  hoverScheduleOverdue: "{n} scheduled reminder(s) waiting to send while the current long turn is running or the session is idle",
  hoverSchedulePaused: "{n} paused reminder(s)",
  /** 与 zh 侧同键：措辞与 group-status 的 `status.scheduled` 逐字一致（见 zh 段注释）。 */
  facetScheduled: "Scheduled",
  relMinutes: "in {m} min",
  relHours: "in {h} h",
  relTomorrow: "Tomorrow {time}",
  relDate: "{date} {time}",
  relClock: "{time}",
  attachmentImage: "Reminder image",
  attachmentFile: "Reminder file {name}",
  attachmentPendingSend: "Available after send",
  attachmentUnavailable: "Image unavailable",
  attachmentMore: "{n} more attachment(s)",
  bubbleMarkerLabel: "Scheduled message marker",
  bubbleMarkerHint: "Add a clock marker to messages delivered by /later. left shows it beside the bubble, meta adds a small line above, hover reveals it when the row is hovered; off leaves the official renderer untouched. Only available on kernel 0.2.1 and later.",
  bubbleMarkerOption_off: "Off",
  presenceLabel: "Sidebar status display",
  presenceHint: "Controls the schedule mark on sidebar session rows and the schedule line inside the session hover card. When off, neither appears and the official presentation stays exactly as shipped; reminders are still created and fired, and the pending list and panel are unaffected. Applies as soon as you save.",
  presenceOption_sidebarAndHover: "Show (with hover card)",
  presenceOption_off: "Off",
  bubbleMarkerOption_left: "Beside bubble",
  bubbleMarkerOption_meta: "Above bubble",
  bubbleMarkerOption_hover: "On hover",
  laterMarkerAria: "Scheduled message, delivered {time}",
  laterMarkerTooltip: "Scheduled · delivered {time}",
  laterMarkerTooltipBatch: "Scheduled · delivered {time} · {count} merged",
  laterMarkerMeta: "Scheduled · {time}",
  actionCopy: "Copy",
  actionCopied: "Copied",
  clockMd: "{m}/{d}",
  clockYmd: "{y}-{m}-{d}",
  relPhraseOverdue: "waiting to send",
  relPhraseSoon: "sending soon",
  relPhraseMinutes: "in ~{m} min",
  relPhraseHours: "in ~{h} h",
  relPhraseHoursMinutes: "in ~{h} h {m} min",
  relPhraseDays: "in ~{d} days"
};
var schedDicts = {
  zh,
  en,
  ja: ui_ja_default,
  es: ui_es_default,
  fr: ui_fr_default,
  de: ui_de_default,
  ru: ui_ru_default,
  pt: ui_pt_default
};
function dictFor(localeId) {
  return pickDict(schedDicts, localeId);
}
var format = formatPlaceholders;

// src/client/locales/settings.ja.ts
var dict7 = {
  title: "予約リマインダー",
  description: "セッション内の予約リマインダーの設定を変更します。",
  collapse: "設定を閉じる",
  readOnly: "この配置の設定は読み取り専用です。",
  sectionAppearance: "外観",
  sectionLimits: "上限",
  sectionTime: "時間設定",
  sectionDelivery: "配信設定",
  sectionAdvanced: "高度な書き方",
  betaBadge: "実験的",
  betaBadgeAria: "実験的機能です。挙動はバージョンによって変わる可能性があります",
  sectionItemCount: "{n} 項目",
  advancedSyntaxLabel: "複数回の書き方（+1h*3 / 15:32+16:32）を有効にする",
  advancedSyntaxHint: "/later と /schedule で一度に複数件を作れるようにします：+1h*3（同じ間隔で 3 回）、+1h+1h+0.5h（相対連続）、15:32+16:32 と 9:00+1d（時計時刻を基準に連続。夏時間をまたいでも壁時計の時刻を保ちます）。各件は独立したタスクで、個別に取り消し・編集できます。1 回の命令で最大 10 件です。実験的扱い：展開後の見え方と件数上限はまだ実利用での観察が必要です。",
  showButtonLabel: "予約ボタンを表示",
  showButtonHint: "オフにすると入力バーのツール行に時計ボタンが出なくなります。作成済みのリマインダーは通常どおり発火し、入力欄の下の送信待ちリストに表示されます。",
  showInGroupBadgeLabel: "グループバッジに予約タスクを表示",
  showInGroupBadgeHint: "オフにすると dsh-group-status の折りたたみグループのバッジに「予約タスク」の枠を登録しなくなり、予約タスクの件数がバッジに出なくなります。リマインダー自体は通常どおり発火し、入力欄の下の送信待ちリストとサイドバーの状態には影響しません。dsh-group-status が未導入の場合は見た目に変化はありません。",
  maxSchedulesLabel: "セッションあたりのタスク上限",
  maxSchedulesHint: "1 つのセッションで作成できる予約タスクの最大数です。",
  allowLongPromptsLabel: "長い本文のリマインダーを許可",
  allowLongPromptsHint: "既定の 1000 文字の上限を解除します。オンにすると「本文の文字数上限」で任意の上限を指定できます。オフのときはこの上限は効かず、常に 1000 です。",
  maxPromptCharsLabel: "本文の文字数上限",
  maxPromptCharsHint: "リマインダー本文の最大文字数です（「長い本文のリマインダーを許可」がオンのときだけ有効）。",
  maxPromptCharsLockedHint: "「長い本文のリマインダーを許可」をオンにすると調整できます。",
  smartWindowHint: "「勤務時間」チップとスマートモードの自動スケジュールに使います。",
  smartWindowOrderHint: "5 つの時間帯は次の順で増えていく必要があります：勤務開始 < 昼休み開始 < 昼休み終了 < 勤務終了 < 夜間の静寂開始。",
  workStartLabel: "勤務時間の開始",
  workEndLabel: "勤務時間の終了（夕方の開始）",
  lunchStartLabel: "昼休みの開始",
  lunchEndLabel: "昼休みの終了",
  eveningEndLabel: "夜間の静寂の開始",
  steerDeliveryLabel: "割り込み送信の配信方法",
  steerDeliveryHint: "「割り込み送信」でリマインダーの本文をセッションへ渡すときに使うキューです。",
  steerDeliveryOption_followup: "独立した 1 ターン（推奨）",
  steerDeliveryOption_steer: "現在のターンに挿入（速い）",
  confirmDeliveryLabel: "配信の確認",
  confirmDeliveryHint: "配信後にセッションのログを確認し、メッセージが本当にリクエストに入ったかを確かめます。オフにすると確認しなくなり、到達も保証しません。",
  onUnconfirmedLabel: "未確認のとき",
  onUnconfirmedHint: "配信を確認できなかったときの扱いです。",
  onUnconfirmedOption_keep: "項目を残して再試行（推奨）",
  onUnconfirmedOption_discard: "破棄",
  clockIconStyleLabel: "時計アイコンのスタイル",
  clockIconStyleHint: "サイドバーのセッション行にある予約状態アイコンの表示スタイルです。「自動」は DSH のバージョンに従います：0.3.0 以上は公式の線画、0.2.x はモダンな線画、0.1.x はクラシックなドットマトリクス。",
  clockIconStyleOption_auto: "自動（推奨）",
  clockIconStyleOption_official: "公式の線画（DSH 0.3.0+）",
  clockIconStyleOption_modern: "モダンな線画（DSH 0.2.x）",
  clockIconStyleOption_classic: "クラシックなドットマトリクス（DSH 0.1.x）",
  buttonPlacementLabel: "ボタンの位置",
  buttonPlacementHint: "入力バーのどちら側に時計ボタンを置くか。「右」は既定の位置でモデル選択の直前、「左」はプラスボタンと権限・モードのチップと同じ並びになります。切り替えはページを再読み込みせずに即時反映されます。",
  buttonPlacementOption_right: "右（モデル選択の前、既定）",
  buttonPlacementOption_left: "左（プラスボタンとモードチップの並び）",
  progressBarStyleLabel: "プログレスバーのスタイル",
  progressBarStyleHint: "入力欄の上に表示される予約リマインダーのプログレスバーの見た目を調整します。「公式に同期」はホストのプログレスバーと同じ外観です（角丸 8px のトラック、進行中は公式の光の流れが付き、システムの「視覚効果を減らす」が有効なときは停止します）。「クラシック」は従来のカプセル型トラックを保持します。変更は即座に反映されます。",
  progressBarStyleOption_official: "公式に同期（既定）",
  progressBarStyleOption_classic: "クラシック（カプセル型トラック）",
  steerRiskGuarded: "⚠ ターン開始と重なると飲み込まれることがあります。配信確認はオンなので、届かなかった場合は項目が残り再試行できます。",
  steerRiskUnguarded: "⚠ ターン開始と重なると飲み込まれることがあり、項目も残りません（配信確認がオフです）。",
  discardRisk: "⚠ 未確認のリマインダーはリストから外されます — 気づかれないまま失なわれる可能性が戻ってきます。",
  overriddenLabel: "上書き済み",
  resetLabel: "リセット",
  invalidLabel: "有効な数値を入力してください。",
  invalidTimeLabel: "HH:mm の 24 時間表記で入力してください。",
  save: "保存",
  saving: "保存中…",
  discard: "変更を破棄",
  saveFailed: "保存に失敗しました。もう一度お試しください。",
  loading: "読み込み中…",
  unavailable: "設定は現在利用できません。",
  sectionDisplayToggle: "設定の入口",
  showInSettings: "設定に表示",
  showInSettingsHint: "設定ダイアログにこのプラグインの設定ページを表示します（ページを再読み込みすると反映されます）",
  helpAria: "{label}の説明"
};
var settings_ja_default = dict7;

// src/client/locales/settings.es.ts
var dict8 = {
  title: "Recordatorios programados",
  description: "Configura los parámetros de los recordatorios programados dentro de la sesión.",
  collapse: "Ocultar ajustes",
  readOnly: "Los ajustes de esta instalación son de solo lectura.",
  sectionAppearance: "Aspecto",
  sectionLimits: "Límites",
  sectionTime: "Franjas horarias",
  sectionDelivery: "Entrega",
  sectionAdvanced: "Sintaxis avanzada",
  betaBadge: "Beta",
  betaBadgeAria: "Función beta; el comportamiento puede cambiar entre versiones",
  sectionItemCount: "{n} elementos",
  advancedSyntaxLabel: "Activar la sintaxis de varios elementos (+1h*3 / 15:32+16:32)",
  advancedSyntaxHint: "Permite que /later y /schedule creen varias tareas a la vez: +1h*3 (el mismo intervalo N veces), +1h+1h+0.5h (cadena relativa), 15:32+16:32 y 9:00+1d (ancladas a un reloj de pared: conservan la hora a través del cambio de hora). Cada aparición es una tarea independiente que puedes cancelar o editar por separado; hasta 10 por comando. Marcado como Beta: el resultado al expandir y el límite de 10 tareas aún necesitan observación en uso real.",
  showButtonLabel: "Mostrar el botón de programación",
  showButtonHint: "Oculta el botón de reloj en la barra de entrada. Los recordatorios existentes se siguen enviando y permanecen visibles en la lista inferior del cuadro de texto.",
  showInGroupBadgeLabel: "Mostrar los programados en la insignia de grupo",
  showInGroupBadgeHint: "Deja de registrar la celda «Programados» en la insignia de grupo plegado de dsh-group-status, así que su recuento desaparece. Los recordatorios se siguen enviando y permanecen visibles en la lista inferior y en la barra lateral; esta fila no tiene efecto visible si dsh-group-status no está instalado.",
  maxSchedulesLabel: "Máximo de tareas por sesión",
  maxSchedulesHint: "Número máximo de recordatorios programados permitidos por sesión.",
  allowLongPromptsLabel: "Permitir recordatorios largos",
  allowLongPromptsHint: "Quita el límite predeterminado de 1000 caracteres. Una vez activado, «Máximo de caracteres» permite fijar un tope propio; mientras esté desactivado ese tope no se aplica y se queda en 1000.",
  maxPromptCharsLabel: "Máximo de caracteres",
  maxPromptCharsHint: "Número máximo de caracteres por recordatorio (solo se aplica con «Permitir recordatorios largos» activado).",
  maxPromptCharsLockedHint: "Ajustable tras activar «Permitir recordatorios largos».",
  smartWindowHint: "Lo usan el chip «Horario laboral» y la programación automática del modo inteligente.",
  smartWindowOrderHint: "Las cinco franjas deben aumentar en orden: inicio de trabajo < inicio de la comida < fin de la comida < fin de trabajo < inicio del silencio nocturno.",
  workStartLabel: "Inicio de la jornada",
  workEndLabel: "Fin de la jornada (inicio de la tarde)",
  lunchStartLabel: "Inicio de la comida",
  lunchEndLabel: "Fin de la comida",
  eveningEndLabel: "Inicio del silencio nocturno",
  steerDeliveryLabel: "Entrega al interrumpir",
  steerDeliveryHint: "Cola en la que entra el contenido del recordatorio al pulsar «Enviar ahora».",
  steerDeliveryOption_followup: "Turno propio (recomendado)",
  steerDeliveryOption_steer: "Turno actual (más rápido)",
  confirmDeliveryLabel: "Confirmar entrega",
  confirmDeliveryHint: "Tras enviar, revisa el registro de la sesión para confirmar que el mensaje entró realmente en una petición. Si lo desactivas se omite la comprobación y ya no se garantiza la entrega.",
  onUnconfirmedLabel: "Si no se confirma",
  onUnconfirmedHint: "Qué hacer cuando no se puede confirmar la entrega.",
  onUnconfirmedOption_keep: "Conservar para reintentar (recomendado)",
  onUnconfirmedOption_discard: "Descartar",
  clockIconStyleLabel: "Estilo del icono de reloj",
  clockIconStyleHint: "Estilo del icono de estado de programación en las filas de la barra lateral. «Automático» sigue la versión de DSH: trazo oficial en 0.3.0+, trazo moderno en 0.2.x, matriz de puntos clásica en 0.1.x.",
  clockIconStyleOption_auto: "Automático (recomendado)",
  clockIconStyleOption_official: "Trazo oficial (DSH 0.3.0+)",
  clockIconStyleOption_modern: "Trazo moderno (DSH 0.2.x)",
  clockIconStyleOption_classic: "Matriz de puntos clásica (DSH 0.1.x)",
  buttonPlacementLabel: "Posición del botón",
  buttonPlacementHint: "En qué lado de la barra de entrada se sitúa el botón de reloj. «Derecha» es la posición predeterminada, justo antes del selector de modelo; «izquierda» se une al botón más y a los chips de permisos/modo. El cambio se aplica al instante, sin recargar la página.",
  buttonPlacementOption_right: "Derecha (antes del selector de modelo, predeterminada)",
  buttonPlacementOption_left: "Izquierda (con el botón más y los chips de modo)",
  progressBarStyleLabel: "Estilo de la barra de progreso",
  progressBarStyleHint: "Ajusta el aspecto de las barras de progreso de los recordatorios sobre el cuadro de entrada. «Sincronizado con el oficial» coincide con la barra de progreso del anfitrión (pista redondeada de 8 px, con el brillo oficial mientras está activa salvo que el sistema tenga activada la reducción de movimiento); «Clásico» conserva la pista en forma de píldora anterior. Se aplica al instante.",
  progressBarStyleOption_official: "Sincronizado con el oficial (predeterminado)",
  progressBarStyleOption_classic: "Clásico (pista en píldora)",
  steerRiskGuarded: "⚠ Puede perderse si coincide con el inicio de un turno; la confirmación de entrega está activada, así que un recordatorio no entregado se conserva y se puede reintentar.",
  steerRiskUnguarded: "⚠ Puede perderse si coincide con el inicio de un turno, y el recordatorio NO se conservará (la confirmación de entrega está desactivada).",
  discardRisk: "⚠ Los recordatorios no confirmados se quitan de la lista — la pérdida silenciosa vuelve a ser posible.",
  overriddenLabel: "Anulado",
  resetLabel: "Restablecer",
  invalidLabel: "Introduce un número válido.",
  invalidTimeLabel: "Usa el formato de 24 horas HH:mm.",
  save: "Guardar",
  saving: "Guardando…",
  discard: "Descartar cambios",
  saveFailed: "No se pudo guardar; inténtalo de nuevo.",
  loading: "Cargando…",
  unavailable: "Ajustes no disponibles.",
  sectionDisplayToggle: "Entrada de ajustes",
  showInSettings: "Mostrar en ajustes",
  showInSettingsHint: "Muestra la página de ajustes de este plugin en el diálogo de ajustes (recarga la página para que surta efecto)",
  helpAria: "Información sobre {label}"
};
var settings_es_default = dict8;

// src/client/locales/settings.fr.ts
var dict9 = {
  title: "Rappels programmés",
  description: "Configurez les paramètres des rappels programmés dans la session.",
  collapse: "Masquer les réglages",
  readOnly: "Les réglages de ce déploiement sont en lecture seule.",
  sectionAppearance: "Apparence",
  sectionLimits: "Limites",
  sectionTime: "Plages horaires",
  sectionDelivery: "Livraison",
  sectionAdvanced: "Syntaxe avancée",
  betaBadge: "Bêta",
  betaBadgeAria: "Fonction bêta ; le comportement peut changer d’une version à l’autre",
  sectionItemCount: "{n} éléments",
  advancedSyntaxLabel: "Activer la syntaxe multiple (+1h*3 / 15:32+16:32)",
  advancedSyntaxHint: "Permet à /later et /schedule de créer plusieurs tâches d’un coup : +1h*3 (même intervalle N fois), +1h+1h+0.5h (chaîne relative), 15:32+16:32 et 9:00+1d (ancrées sur une horloge murale : l’heure est conservée lors du changement d’heure). Chaque occurrence est une tâche indépendante, annulable ou modifiable séparément ; jusqu’à 10 par commande. Marqué Bêta : le rendu déplié et la limite de 10 tâches demandent encore une observation en usage réel.",
  showButtonLabel: "Afficher le bouton de programmation",
  showButtonHint: "Masque le bouton horloge de la barre de saisie. Les rappels existants continuent de se déclencher et restent visibles dans la liste sous le champ de saisie.",
  showInGroupBadgeLabel: "Afficher les programmés dans le badge de groupe",
  showInGroupBadgeHint: "Cesse d’enregistrer la case « Programmés » dans le badge de groupe replié de dsh-group-status, dont le compteur disparaît alors. Les rappels continuent de se déclencher et restent visibles dans la liste sous le champ de saisie et dans la barre latérale ; cette ligne n’a aucun effet visible si dsh-group-status n’est pas installé.",
  maxSchedulesLabel: "Nombre maximal de tâches par session",
  maxSchedulesHint: "Nombre maximal de rappels programmés autorisé par session.",
  allowLongPromptsLabel: "Autoriser les rappels longs",
  allowLongPromptsHint: "Lève la limite par défaut de 1000 caractères. Une fois activé, « Nombre maximal de caractères » permet de fixer un plafond personnalisé ; désactivé, ce plafond ne s’applique pas et reste à 1000.",
  maxPromptCharsLabel: "Nombre maximal de caractères",
  maxPromptCharsHint: "Nombre maximal de caractères par rappel (effectif uniquement quand « Autoriser les rappels longs » est activé).",
  maxPromptCharsLockedHint: "Réglable après avoir activé « Autoriser les rappels longs ».",
  smartWindowHint: "Utilisé par la puce « Heures de travail » et la programmation automatique du mode intelligent.",
  smartWindowOrderHint: "Les cinq plages doivent croître dans cet ordre : début du travail < début de la pause déjeuner < fin de la pause déjeuner < fin du travail < début du silence nocturne.",
  workStartLabel: "Début de la journée de travail",
  workEndLabel: "Fin de la journée de travail (début de soirée)",
  lunchStartLabel: "Début de la pause déjeuner",
  lunchEndLabel: "Fin de la pause déjeuner",
  eveningEndLabel: "Début du silence nocturne",
  steerDeliveryLabel: "Livraison de l’envoi immédiat",
  steerDeliveryHint: "File dans laquelle entre le contenu du rappel quand vous cliquez sur « Envoyer maintenant ».",
  steerDeliveryOption_followup: "Tour distinct (recommandé)",
  steerDeliveryOption_steer: "Tour en cours (plus rapide)",
  confirmDeliveryLabel: "Confirmer la livraison",
  confirmDeliveryHint: "Après l’envoi, vérifie le journal de la session pour confirmer que le message est bien entré dans une requête. Désactivé, la vérification est ignorée et la livraison n’est plus garantie.",
  onUnconfirmedLabel: "Si non confirmée",
  onUnconfirmedHint: "Que faire lorsque la livraison ne peut pas être confirmée.",
  onUnconfirmedOption_keep: "Conserver pour réessayer (recommandé)",
  onUnconfirmedOption_discard: "Jeter",
  clockIconStyleLabel: "Style de l’icône horloge",
  clockIconStyleHint: "Style d’affichage de l’icône d’état de programmation dans les lignes de la barre latérale. « Automatique » suit la version de DSH : trait officiel sur 0.3.0+, trait moderne sur 0.2.x, matrice de points classique sur 0.1.x.",
  clockIconStyleOption_auto: "Automatique (recommandé)",
  clockIconStyleOption_official: "Trait officiel (DSH 0.3.0+)",
  clockIconStyleOption_modern: "Trait moderne (DSH 0.2.x)",
  clockIconStyleOption_classic: "Matrice de points classique (DSH 0.1.x)",
  buttonPlacementLabel: "Position du bouton",
  buttonPlacementHint: "De quel côté de la barre de saisie se trouve le bouton horloge. « Droite » est la position par défaut, juste avant le sélecteur de modèle ; « gauche » rejoint le bouton plus et les puces de permission/mode. Le changement s'applique immédiatement, sans recharger la page.",
  buttonPlacementOption_right: "Droite (avant le sélecteur de modèle, par défaut)",
  buttonPlacementOption_left: "Gauche (avec le bouton plus et les puces de mode)",
  progressBarStyleLabel: "Style de la barre de progression",
  progressBarStyleHint: "Règle l’apparence des barres de progression des rappels au-dessus de la zone de saisie. « Synchronisé avec l’officiel » reprend la barre de progression de l’hôte (piste arrondie de 8 px, avec le reflet officiel pendant l’activité sauf si la réduction des animations est activée) ; « Classique » conserve l’ancienne piste en pilule. S’applique immédiatement.",
  progressBarStyleOption_official: "Synchronisé avec l’officiel (par défaut)",
  progressBarStyleOption_classic: "Classique (piste en pilule)",
  steerRiskGuarded: "⚠ Peut être avalé en cas de collision avec le début d’un tour ; la confirmation de livraison est active, donc un rappel non livré est conservé et peut être réessayé.",
  steerRiskUnguarded: "⚠ Peut être avalé en cas de collision avec le début d’un tour, et le rappel ne sera PAS conservé (confirmation de livraison désactivée).",
  discardRisk: "⚠ Les rappels non confirmés sont retirés de la liste — la perte silencieuse redevient possible.",
  overriddenLabel: "Remplacé",
  resetLabel: "Réinitialiser",
  invalidLabel: "Saisissez un nombre valide.",
  invalidTimeLabel: "Utilisez le format 24 heures HH:mm.",
  save: "Enregistrer",
  saving: "Enregistrement…",
  discard: "Abandonner les modifications",
  saveFailed: "Échec de l’enregistrement, veuillez réessayer.",
  loading: "Chargement…",
  unavailable: "Réglages indisponibles.",
  sectionDisplayToggle: "Entrée des réglages",
  showInSettings: "Afficher dans les réglages",
  showInSettingsHint: "Affiche la page de réglages de cette extension dans la boîte de dialogue des réglages (actualisez la page pour que cela prenne effet)",
  helpAria: "Informations sur {label}"
};
var settings_fr_default = dict9;

// src/client/locales/settings.de.ts
var dict10 = {
  title: "Geplante Erinnerungen",
  description: "Einstellungen für geplante Erinnerungen innerhalb der Sitzung.",
  collapse: "Einstellungen ausblenden",
  readOnly: "Die Einstellungen dieser Installation sind schreibgeschützt.",
  sectionAppearance: "Darstellung",
  sectionLimits: "Grenzen",
  sectionTime: "Zeitfenster",
  sectionDelivery: "Zustellung",
  sectionAdvanced: "Erweiterte Syntax",
  betaBadge: "Beta",
  betaBadgeAria: "Beta-Funktion; das Verhalten kann sich zwischen Versionen ändern",
  sectionItemCount: "{n} Einträge",
  advancedSyntaxLabel: "Mehrfach-Syntax aktivieren (+1h*3 / 15:32+16:32)",
  advancedSyntaxHint: "Erlaubt /later und /schedule, mehrere Aufgaben auf einmal anzulegen: +1h*3 (gleiches Intervall N Mal), +1h+1h+0.5h (relative Kette), 15:32+16:32 und 9:00+1d (an einer Wanduhr verankert: die Uhrzeit bleibt über die Zeitumstellung hinweg erhalten). Jedes Vorkommen ist eine eigene Aufgabe, die du einzeln abbrechen oder bearbeiten kannst; bis zu 10 pro Befehl. Als Beta markiert: das aufgeklappte Ergebnis und die Grenze von 10 Aufgaben brauchen noch Beobachtung im Alltag.",
  showButtonLabel: "Planen-Schaltfläche anzeigen",
  showButtonHint: "Blendet die Uhr-Schaltfläche in der Eingabeleiste aus. Bereits angelegte Erinnerungen werden weiter ausgelöst und bleiben in der Liste unter dem Eingabefeld sichtbar.",
  showInGroupBadgeLabel: "Geplante im Gruppen-Badge anzeigen",
  showInGroupBadgeHint: "Registriert das Feld „Geplant“ nicht mehr im Badge eingeklappter Gruppen von dsh-group-status, dessen Zähler dadurch verschwindet. Erinnerungen werden weiter ausgelöst und bleiben in der Liste unter dem Eingabefeld und in der Seitenleiste sichtbar; diese Zeile hat keine sichtbare Wirkung, wenn dsh-group-status nicht installiert ist.",
  maxSchedulesLabel: "Maximale Aufgaben pro Sitzung",
  maxSchedulesHint: "Maximale Anzahl geplanter Erinnerungen pro Sitzung.",
  allowLongPromptsLabel: "Lange Erinnerungen erlauben",
  allowLongPromptsHint: "Hebt die Vorgabe von 1000 Zeichen auf. Aktiviert lässt sich mit „Maximale Zeichenzahl“ eine eigene Obergrenze festlegen; deaktiviert bleibt sie wirkungslos und beträgt 1000.",
  maxPromptCharsLabel: "Maximale Zeichenzahl",
  maxPromptCharsHint: "Maximale Zeichenzahl pro Erinnerung (greift nur, wenn „Lange Erinnerungen erlauben“ aktiv ist).",
  maxPromptCharsLockedHint: "Einstellbar, nachdem „Lange Erinnerungen erlauben“ aktiviert wurde.",
  smartWindowHint: "Wird vom Chip „Arbeitszeit“ und der automatischen Planung im intelligenten Modus verwendet.",
  smartWindowOrderHint: "Die fünf Zeitfenster müssen aufsteigend sein: Arbeitsbeginn < Mittagspause Beginn < Mittagspause Ende < Arbeitsende < Beginn der Nachtruhe.",
  workStartLabel: "Arbeitsbeginn",
  workEndLabel: "Arbeitsende (Abendbeginn)",
  lunchStartLabel: "Mittagspause Beginn",
  lunchEndLabel: "Mittagspause Ende",
  eveningEndLabel: "Beginn der Nachtruhe",
  steerDeliveryLabel: "Zustellung beim Dazwischenwerfen",
  steerDeliveryHint: "In welche Warteschlange der Erinnerungstext gelangt, wenn du „Jetzt senden“ drückst.",
  steerDeliveryOption_followup: "Eigener Zug (empfohlen)",
  steerDeliveryOption_steer: "Aktueller Zug (schneller)",
  confirmDeliveryLabel: "Zustellung bestätigen",
  confirmDeliveryHint: "Prüft nach dem Senden das Sitzungsprotokoll, ob die Nachricht wirklich in eine Anfrage eingegangen ist. Deaktiviert entfällt die Prüfung und die Zustellung ist nicht mehr garantiert.",
  onUnconfirmedLabel: "Wenn unbestätigt",
  onUnconfirmedHint: "Was geschieht, wenn die Zustellung nicht bestätigt werden kann.",
  onUnconfirmedOption_keep: "Behalten und erneut versuchen (empfohlen)",
  onUnconfirmedOption_discard: "Verwerfen",
  clockIconStyleLabel: "Uhrsymbol-Stil",
  clockIconStyleHint: "Darstellung des Planungsstatussymbols in den Zeilen der Seitenleiste. „Automatisch“ folgt der DSH-Version: offizieller Strich ab 0.3.0, moderner Strich auf 0.2.x, klassische Punktmatrix auf 0.1.x.",
  clockIconStyleOption_auto: "Automatisch (empfohlen)",
  clockIconStyleOption_official: "Offizieller Strich (DSH 0.3.0+)",
  clockIconStyleOption_modern: "Moderner Strich (DSH 0.2.x)",
  clockIconStyleOption_classic: "Klassische Punktmatrix (DSH 0.1.x)",
  buttonPlacementLabel: "Schaltflächenposition",
  buttonPlacementHint: "Auf welcher Seite der Eingabeleiste die Uhr-Schaltfläche sitzt. „Rechts“ ist die Standardposition direkt vor der Modellauswahl; „links“ steht bei der Plus-Schaltfläche und den Berechtigungs-/Modus-Chips. Die Änderung wirkt sofort, ohne Neuladen der Seite.",
  buttonPlacementOption_right: "Rechts (vor der Modellauswahl, Standard)",
  buttonPlacementOption_left: "Links (bei Plus-Schaltfläche und Modus-Chips)",
  progressBarStyleLabel: "Stil des Fortschrittsbalkens",
  progressBarStyleHint: "Legt das Aussehen der Erinnerungs-Fortschrittsbalken über der Eingabeleiste fest. „Offiziell synchron“ entspricht dem Fortschrittsbalken des Hosts (abgerundete 8-px-Spur, bei aktiven Erinnerungen mit offiziellem Schimmer, der bei reduzierter Bewegung pausiert); „Klassisch“ behält die bisherige Pillen-Spur. Die Änderung wirkt sofort.",
  progressBarStyleOption_official: "Offiziell synchron (Standard)",
  progressBarStyleOption_classic: "Klassisch (Pillen-Spur)",
  steerRiskGuarded: "⚠ Kann beim Zusammenstoß mit einem Zugbeginn verschluckt werden; die Zustellbestätigung ist an, eine nicht zugestellte Erinnerung bleibt erhalten und kann erneut versucht werden.",
  steerRiskUnguarded: "⚠ Kann beim Zusammenstoß mit einem Zugbeginn verschluckt werden, und die Erinnerung wird NICHT behalten (Zustellbestätigung ist aus).",
  discardRisk: "⚠ Unbestätigte Erinnerungen werden aus der Liste entfernt — stiller Verlust wird wieder möglich.",
  overriddenLabel: "Überschrieben",
  resetLabel: "Zurücksetzen",
  invalidLabel: "Bitte eine gültige Zahl eingeben.",
  invalidTimeLabel: "Bitte 24-Stunden-Format HH:mm verwenden.",
  save: "Speichern",
  saving: "Speichern…",
  discard: "Änderungen verwerfen",
  saveFailed: "Speichern fehlgeschlagen, bitte erneut versuchen.",
  loading: "Lädt…",
  unavailable: "Einstellungen nicht verfügbar.",
  sectionDisplayToggle: "Einstellungseintrag",
  showInSettings: "In den Einstellungen anzeigen",
  showInSettingsHint: "Zeigt die Einstellungsseite dieses Plugins im Einstellungsdialog an (Seite neu laden, damit es wirkt)",
  helpAria: "Informationen zu {label}"
};
var settings_de_default = dict10;

// src/client/locales/settings.ru.ts
var dict11 = {
  title: "Запланированные напоминания",
  description: "Настройки запланированных напоминаний внутри сессии.",
  collapse: "Скрыть настройки",
  readOnly: "Настройки этой установки доступны только для чтения.",
  sectionAppearance: "Внешний вид",
  sectionLimits: "Ограничения",
  sectionTime: "Временные окна",
  sectionDelivery: "Доставка",
  sectionAdvanced: "Расширенный синтаксис",
  betaBadge: "Бета",
  betaBadgeAria: "Бета-функция; поведение может меняться между версиями",
  sectionItemCount: "{n} пунктов",
  advancedSyntaxLabel: "Включить запись нескольких напоминаний (+1h*3 / 15:32+16:32)",
  advancedSyntaxHint: "Позволяет /later и /schedule создавать несколько задач сразу: +1h*3 (тот же интервал N раз), +1h+1h+0.5h (относительная цепочка), 15:32+16:32 и 9:00+1d (привязка к настенным часам: время сохраняется при переходе на летнее/зимнее время). Каждое вхождение — независимая задача, её можно отдельно отменить или изменить; максимум 10 за команду. Помечено как бета: внешний вид в развёрнутом состоянии и лимит в 10 задач ещё требуют наблюдения в реальном использовании.",
  showButtonLabel: "Показывать кнопку планирования",
  showButtonHint: "Скрывает кнопку с часами в панели ввода. Уже созданные напоминания продолжают срабатывать и остаются видны в списке под полем ввода.",
  showInGroupBadgeLabel: "Показывать запланированные в значке группы",
  showInGroupBadgeHint: "Перестаёт регистрировать ячейку «Запланировано» в значке свёрнутой группы dsh-group-status, поэтому счётчик на нём исчезает. Напоминания продолжают срабатывать и остаются видны в списке под полем ввода и в боковой панели; у этой строки нет видимого эффекта, если dsh-group-status не установлен.",
  maxSchedulesLabel: "Максимум задач на сессию",
  maxSchedulesHint: "Максимальное число запланированных напоминаний на одну сессию.",
  allowLongPromptsLabel: "Разрешить длинные напоминания",
  allowLongPromptsHint: "Снимает ограничение по умолчанию в 1000 символов. После включения параметр «Максимум символов» позволяет задать свой предел; пока он выключен, предел не действует и равен 1000.",
  maxPromptCharsLabel: "Максимум символов",
  maxPromptCharsHint: "Максимальное число символов в напоминании (действует только при включённом «Разрешить длинные напоминания»).",
  maxPromptCharsLockedHint: "Настраивается после включения «Разрешить длинные напоминания».",
  smartWindowHint: "Используется чипом «Рабочие часы» и автоматическим планированием в умном режиме.",
  smartWindowOrderHint: "Пять окон должны идти по возрастанию: начало работы < начало обеда < конец обеда < конец работы < начало ночной тишины.",
  workStartLabel: "Начало рабочего дня",
  workEndLabel: "Конец рабочего дня (начало вечера)",
  lunchStartLabel: "Начало обеда",
  lunchEndLabel: "Конец обеда",
  eveningEndLabel: "Начало ночной тишины",
  steerDeliveryLabel: "Доставка немедленной отправки",
  steerDeliveryHint: "В какую очередь попадает текст напоминания при нажатии «Отправить сейчас».",
  steerDeliveryOption_followup: "Отдельный ход (рекомендуется)",
  steerDeliveryOption_steer: "Текущий ход (быстрее)",
  confirmDeliveryLabel: "Подтверждать доставку",
  confirmDeliveryHint: "После отправки проверяет журнал сессии и убеждается, что сообщение действительно попало в запрос. Если выключено, проверка не выполняется и доставка не гарантируется.",
  onUnconfirmedLabel: "Если не подтверждено",
  onUnconfirmedHint: "Что делать, когда доставку не удалось подтвердить.",
  onUnconfirmedOption_keep: "Оставить для повтора (рекомендуется)",
  onUnconfirmedOption_discard: "Отбросить",
  clockIconStyleLabel: "Стиль значка часов",
  clockIconStyleHint: "Стиль значка состояния планирования в строках боковой панели. «Авто» следует версии DSH: официальный контур на 0.3.0+, современный контур на 0.2.x, классический точечный стиль на 0.1.x.",
  clockIconStyleOption_auto: "Авто (рекомендуется)",
  clockIconStyleOption_official: "Официальный контур (DSH 0.3.0+)",
  clockIconStyleOption_modern: "Современный контур (DSH 0.2.x)",
  clockIconStyleOption_classic: "Классический точечный стиль (DSH 0.1.x)",
  buttonPlacementLabel: "Положение кнопки",
  buttonPlacementHint: "С какой стороны панели ввода находится кнопка часов. «Справа» — положение по умолчанию, сразу перед выбором модели; «слева» — вместе с кнопкой «плюс» и чипами разрешений/режима. Переключение применяется сразу, без перезагрузки страницы.",
  buttonPlacementOption_right: "Справа (перед выбором модели, по умолчанию)",
  buttonPlacementOption_left: "Слева (с кнопкой «плюс» и чипами режима)",
  progressBarStyleLabel: "Стиль индикатора прогресса",
  progressBarStyleHint: "Настраивает внешний вид индикаторов прогресса напоминаний над полем ввода. «Как в официальном» повторяет индикатор хоста (скруглённая дорожка 8 px, с официальным бликом во время работы, если не включено уменьшение движения); «Классический» сохраняет прежнюю дорожку в виде капсулы. Изменение применяется сразу.",
  progressBarStyleOption_official: "Как в официальном (по умолчанию)",
  progressBarStyleOption_classic: "Классический (дорожка-капсула)",
  steerRiskGuarded: "⚠ Может быть проглочено при столкновении с началом хода; подтверждение доставки включено, поэтому недоставленное напоминание сохраняется и его можно повторить.",
  steerRiskUnguarded: "⚠ Может быть проглочено при столкновении с началом хода, и напоминание НЕ сохранится (подтверждение доставки выключено).",
  discardRisk: "⚠ Неподтверждённые напоминания удаляются из списка — тихая потеря снова становится возможной.",
  overriddenLabel: "Переопределено",
  resetLabel: "Сбросить",
  invalidLabel: "Введите корректное число.",
  invalidTimeLabel: "Используйте 24-часовой формат HH:mm.",
  save: "Сохранить",
  saving: "Сохранение…",
  discard: "Отменить изменения",
  saveFailed: "Не удалось сохранить, попробуйте ещё раз.",
  loading: "Загрузка…",
  unavailable: "Настройки недоступны.",
  sectionDisplayToggle: "Пункт настроек",
  showInSettings: "Показывать в настройках",
  showInSettingsHint: "Показывает страницу настроек этого плагина в диалоге настроек (для применения обновите страницу)",
  helpAria: "Описание: {label}"
};
var settings_ru_default = dict11;

// src/client/locales/settings.pt.ts
var dict12 = {
  title: "Lembretes agendados",
  description: "Configure os parâmetros dos lembretes agendados dentro da sessão.",
  collapse: "Ocultar configurações",
  readOnly: "As configurações desta instalação são somente leitura.",
  sectionAppearance: "Aparência",
  sectionLimits: "Limites",
  sectionTime: "Janelas de horário",
  sectionDelivery: "Entrega",
  sectionAdvanced: "Sintaxe avançada",
  betaBadge: "Beta",
  betaBadgeAria: "Recurso beta; o comportamento pode mudar entre versões",
  sectionItemCount: "{n} itens",
  advancedSyntaxLabel: "Ativar a sintaxe de vários itens (+1h*3 / 15:32+16:32)",
  advancedSyntaxHint: "Permite que /later e /schedule criem várias tarefas de uma vez: +1h*3 (o mesmo intervalo N vezes), +1h+1h+0.5h (cadeia relativa), 15:32+16:32 e 9:00+1d (ancoradas no relógio de parede: a hora é mantida na mudança de horário de verão). Cada ocorrência é uma tarefa independente que você pode cancelar ou editar separadamente; até 10 por comando. Marcado como Beta: o resultado expandido e o limite de 10 tarefas ainda precisam de observação no uso real.",
  showButtonLabel: "Mostrar o botão de agendamento",
  showButtonHint: "Oculta o botão de relógio na barra de entrada. Os lembretes existentes continuam disparando e permanecem visíveis na lista abaixo do campo de texto.",
  showInGroupBadgeLabel: "Mostrar os agendados no selo de grupo",
  showInGroupBadgeHint: "Deixa de registrar a célula “Agendados” no selo de grupo recolhido do dsh-group-status, então a contagem desaparece. Os lembretes continuam disparando e permanecem visíveis na lista abaixo do campo de texto e na barra lateral; esta linha não tem efeito visível se o dsh-group-status não estiver instalado.",
  maxSchedulesLabel: "Máximo de tarefas por sessão",
  maxSchedulesHint: "Número máximo de lembretes agendados permitido por sessão.",
  allowLongPromptsLabel: "Permitir lembretes longos",
  allowLongPromptsHint: "Remove o limite padrão de 1000 caracteres. Uma vez ativado, “Máximo de caracteres” permite definir um teto próprio; enquanto desativado esse teto não vale e fica em 1000.",
  maxPromptCharsLabel: "Máximo de caracteres",
  maxPromptCharsHint: "Número máximo de caracteres por lembrete (só vale quando “Permitir lembretes longos” está ativado).",
  maxPromptCharsLockedHint: "Ajustável após ativar “Permitir lembretes longos”.",
  smartWindowHint: "Usado pelo chip “Horário de trabalho” e pelo agendamento automático do modo inteligente.",
  smartWindowOrderHint: "As cinco janelas devem crescer nesta ordem: início do trabalho < início do almoço < fim do almoço < fim do trabalho < início do silêncio noturno.",
  workStartLabel: "Início do expediente",
  workEndLabel: "Fim do expediente (início da noite)",
  lunchStartLabel: "Início do almoço",
  lunchEndLabel: "Fim do almoço",
  eveningEndLabel: "Início do silêncio noturno",
  steerDeliveryLabel: "Entrega ao enviar agora",
  steerDeliveryHint: "Em qual fila o conteúdo do lembrete entra ao clicar em “Enviar agora”.",
  steerDeliveryOption_followup: "Turno próprio (recomendado)",
  steerDeliveryOption_steer: "Turno atual (mais rápido)",
  confirmDeliveryLabel: "Confirmar entrega",
  confirmDeliveryHint: "Depois do envio, confere o log da sessão para confirmar que a mensagem realmente entrou numa requisição. Desativado, a verificação é ignorada e a entrega deixa de ser garantida.",
  onUnconfirmedLabel: "Se não confirmada",
  onUnconfirmedHint: "O que fazer quando não for possível confirmar a entrega.",
  onUnconfirmedOption_keep: "Manter para tentar de novo (recomendado)",
  onUnconfirmedOption_discard: "Descartar",
  clockIconStyleLabel: "Estilo do ícone de relógio",
  clockIconStyleHint: "Estilo do ícone de status de agendamento nas linhas da barra lateral. «Automático» segue a versão do DSH: traço oficial no 0.3.0+, traço moderno no 0.2.x, matriz de pontos clássica no 0.1.x.",
  clockIconStyleOption_auto: "Automático (recomendado)",
  clockIconStyleOption_official: "Traço oficial (DSH 0.3.0+)",
  clockIconStyleOption_modern: "Traço moderno (DSH 0.2.x)",
  clockIconStyleOption_classic: "Matriz de pontos clássica (DSH 0.1.x)",
  buttonPlacementLabel: "Posição do botão",
  buttonPlacementHint: "De que lado da barra de entrada fica o botão de relógio. «Direita» é a posição predefinida, logo antes do seletor de modelo; «esquerda» junta-se ao botão mais e aos chips de permissão/modo. A alteração aplica-se imediatamente, sem recarregar a página.",
  buttonPlacementOption_right: "Direita (antes do seletor de modelo, predefinida)",
  buttonPlacementOption_left: "Esquerda (com o botão mais e os chips de modo)",
  progressBarStyleLabel: "Estilo da barra de progresso",
  progressBarStyleHint: "Ajusta a aparência das barras de progresso dos lembretes acima do campo de entrada. «Sincronizado com o oficial» acompanha a barra de progresso do host (trilho arredondado de 8 px, com o brilho oficial enquanto ativa, salvo se a redução de movimento estiver ativada); «Clássico» mantém o trilho em pílula anterior. Aplica-se na hora.",
  progressBarStyleOption_official: "Sincronizado com o oficial (padrão)",
  progressBarStyleOption_classic: "Clássico (trilho em pílula)",
  steerRiskGuarded: "⚠ Pode ser engolido ao colidir com o início de um turno; a confirmação de entrega está ativada, então um lembrete não entregue é mantido e pode ser tentado de novo.",
  steerRiskUnguarded: "⚠ Pode ser engolido ao colidir com o início de um turno, e o lembrete NÃO será mantido (a confirmação de entrega está desativada).",
  discardRisk: "⚠ Lembretes não confirmados são removidos da lista — a perda silenciosa volta a ser possível.",
  overriddenLabel: "Substituído",
  resetLabel: "Redefinir",
  invalidLabel: "Digite um número válido.",
  invalidTimeLabel: "Use o formato de 24 horas HH:mm.",
  save: "Salvar",
  saving: "Salvando…",
  discard: "Descartar alterações",
  saveFailed: "Falha ao salvar; tente novamente.",
  loading: "Carregando…",
  unavailable: "Configurações indisponíveis.",
  sectionDisplayToggle: "Entrada das configurações",
  showInSettings: "Mostrar nas configurações",
  showInSettingsHint: "Mostra a página de configurações deste plugin na janela de configurações (recarregue a página para aplicar)",
  helpAria: "Informações sobre {label}"
};
var settings_pt_default = dict12;

// src/client/locales/settings.ts
var zh2 = {
  title: "定时提醒",
  description: "配置会话内定时提醒的参数。",
  collapse: "收起设置",
  readOnly: "本部署的设置为只读。",
  sectionAppearance: "外观",
  sectionLimits: "容量限制",
  sectionTime: "时间设置",
  sectionDelivery: "投递设置",
  sectionAdvanced: "高级语法",
  betaBadge: "实验性",
  betaBadgeAria: "实验性功能，行为可能随版本调整",
  sectionItemCount: "{n} 项",
  advancedSyntaxLabel: "启用多次写法（+1h*3 / 15:32+16:32）",
  advancedSyntaxHint: "让 /later 与 /schedule 支持一次写多条：+1h*3（等间隔 3 次）、+1h+1h+0.5h（相对序列）、15:32+16:32 与 9:00+1d（锚点序列，按墙钟推进，跨夏令时不漂）。每条都是独立任务，可单独取消或编辑；单次最多 10 条。标记为实验性：展开后的观感与条数上限仍需观察。",
  showButtonLabel: "显示定时按钮",
  showButtonHint: "关闭后输入框工具行不再显示时钟按钮；已创建的提醒仍会照常触发，并在输入框下方的待发送列表中显示。",
  showInGroupBadgeLabel: "在分组徽标中显示定时任务",
  showInGroupBadgeHint: "关闭后不再向 dsh-group-status 的折叠分组徽标登记「定时任务」这一格，徽标上不再出现定时任务计数。提醒本身照常触发，输入框下方的待发送列表与侧栏状态不受影响；未安装 dsh-group-status 时这一项没有可见效果。",
  maxSchedulesLabel: "单会话任务上限",
  maxSchedulesHint: "单个会话内允许创建的最大定时任务数量。",
  allowLongPromptsLabel: "允许长文本提醒",
  allowLongPromptsHint: "解除默认 1000 字符的上限。开启后可用「提示字符上限」自定义最大长度；关闭时该上限不生效，恒为 1000。",
  maxPromptCharsLabel: "提示字符上限",
  maxPromptCharsHint: "提醒内容最大字符数（仅在「允许长文本提醒」开启时生效）。",
  maxPromptCharsLockedHint: "开启「允许长文本提醒」后可调。",
  smartWindowHint: "用于「工作时间」芯片与智能模式自动排期。",
  smartWindowOrderHint: "五个时段需依次递增：工作时间开始 < 午休开始 < 午休结束 < 工作时间结束 < 夜间静默起点。",
  workStartLabel: "工作时间开始",
  workEndLabel: "工作时间结束（晚间开始）",
  lunchStartLabel: "午休开始",
  lunchEndLabel: "午休结束",
  eveningEndLabel: "夜间静默起点",
  steerDeliveryLabel: "插话投递方式",
  steerDeliveryHint: "「插话发送」把提醒内容推给会话时进入的队列。",
  steerDeliveryOption_followup: "独立成一轮（推荐）",
  steerDeliveryOption_steer: "插入当前回合（更快）",
  confirmDeliveryLabel: "投递确认",
  confirmDeliveryHint: "投递后核对会话日志，确认消息真正进入请求。关闭则不再核对，也不保证送达。",
  onUnconfirmedLabel: "未确认时",
  onUnconfirmedHint: "投递未能确认时的处理方式。",
  onUnconfirmedOption_keep: "保留条目可重试（推荐）",
  onUnconfirmedOption_discard: "丢弃",
  clockIconStyleLabel: "时钟图标风格",
  clockIconStyleHint: "侧栏会话行定时状态图标的显示风格。「自动」按 DSH 版本选择：0.3.0 及以上官方描边，0.2.x 现代描边，0.1.x 经典点阵。",
  clockIconStyleOption_auto: "自动（推荐）",
  clockIconStyleOption_official: "官方描边（DSH 0.3.0+）",
  clockIconStyleOption_modern: "现代描边（DSH 0.2.x）",
  clockIconStyleOption_classic: "经典点阵（DSH 0.1.x）",
  buttonPlacementLabel: "按钮位置",
  buttonPlacementHint: "时钟按钮挂在输入框工具行的哪一侧。「右侧」是默认位置（模型选择器左边）；「左侧」与加号、权限/模式芯片同组。切换即时生效，不需要刷新页面。",
  buttonPlacementOption_right: "右侧（模型选择器之前，默认）",
  buttonPlacementOption_left: "左侧（加号与模式芯片同组）",
  progressBarStyleLabel: "进度条风格",
  progressBarStyleHint: "调整输入框上方待发送提醒的进度条外观。官方同步与宿主原生进度条一致（8px 圆角轨道，非暂停时带官方流光，系统开启“减少动态效果”时停止）；原效果保留本插件此前的胶囊样式。切换即时生效。",
  progressBarStyleOption_official: "官方同步（默认）",
  progressBarStyleOption_classic: "原效果（胶囊轨道）",
  steerRiskGuarded: "⚠ 撞上回合启动时可能被吞掉；已开启投递确认，未送达会保留条目并可重试。",
  steerRiskUnguarded: "⚠ 撞上回合启动时可能被吞掉，且不会保留条目（投递确认已关闭）。",
  discardRisk: "⚠ 未确认的提醒会被移出列表 —— 静默丢失将重新变得可能。",
  overriddenLabel: "已覆盖",
  resetLabel: "重置",
  invalidLabel: "请输入有效的数字。",
  invalidTimeLabel: "请使用 HH:mm 24 小时制时间。",
  save: "保存",
  saving: "保存中…",
  discard: "放弃修改",
  saveFailed: "保存失败，请重试。",
  loading: "加载中…",
  unavailable: "设置暂不可用。",
  sectionDisplayToggle: "设置入口",
  showInSettings: "在设置中显示",
  showInSettingsHint: "在设置对话框中显示本插件的设置页（刷新页面后生效）",
  helpAria: "{label}说明"
};
var en2 = {
  title: "Session Scheduler",
  description: "Configure in-session scheduled reminders.",
  collapse: "Hide settings",
  readOnly: "Settings for this deployment are read-only.",
  sectionAppearance: "Appearance",
  sectionLimits: "Limits",
  sectionTime: "Time windows",
  sectionDelivery: "Delivery",
  sectionAdvanced: "Advanced syntax",
  betaBadge: "Beta",
  betaBadgeAria: "Beta feature; behaviour may change between versions",
  sectionItemCount: "{n} items",
  advancedSyntaxLabel: "Multi-shot syntax (+1h*3 / 15:32+16:32)",
  advancedSyntaxHint: "Let /later and /schedule create several tasks at once: +1h*3 (same interval N times), +1h+1h+0.5h (relative chain), 15:32+16:32 and 9:00+1d (anchored on a wall clock — it keeps the clock time across DST). Each occurrence is an independent task you can cancel or edit on its own; up to 10 per command. Marked Beta: the expanded result and the 10-task cap still need real-world observation.",
  showButtonLabel: "Show schedule button",
  showButtonHint: "Hide the clock button on the composer tool row. Existing reminders keep firing and stay visible in the dock below the composer.",
  showInGroupBadgeLabel: "Show scheduled in group badge",
  showInGroupBadgeHint: `Stop registering the "Scheduled" cell on dsh-group-status's folded-group badge, so its count disappears. Reminders keep firing and stay visible in the dock below the composer and in the sidebar; this row has no visible effect when dsh-group-status is not installed.`,
  maxSchedulesLabel: "Max schedules per session",
  maxSchedulesHint: "Maximum number of scheduled reminders allowed per session.",
  allowLongPromptsLabel: "Allow long reminder prompts",
  allowLongPromptsHint: 'Lift the default 1000-character cap. Once enabled, "Max prompt characters" lets you set a custom ceiling; while disabled that ceiling has no effect and stays at 1000.',
  maxPromptCharsLabel: "Max prompt characters",
  maxPromptCharsHint: 'Maximum characters per reminder (takes effect only when "Allow long reminder prompts" is on).',
  maxPromptCharsLockedHint: 'Adjustable after enabling "Allow long reminder prompts".',
  smartWindowHint: "Used by the Work-hours chip and smart auto-scheduling.",
  smartWindowOrderHint: "The five windows must increase in order: work start < lunch start < lunch end < work end < night quiet.",
  workStartLabel: "Work day start",
  workEndLabel: "Work day end (evening start)",
  lunchStartLabel: "Lunch break start",
  lunchEndLabel: "Lunch break end",
  eveningEndLabel: "Night quiet starts at",
  steerDeliveryLabel: "Interject delivery",
  steerDeliveryHint: 'Which queue the reminder content enters when you press "Send interjection".',
  steerDeliveryOption_followup: "Own turn (recommended)",
  steerDeliveryOption_steer: "Current turn (faster)",
  confirmDeliveryLabel: "Confirm delivery",
  confirmDeliveryHint: "After sending, check the session log to confirm the message actually entered a request. Turning this off skips the check and no longer guarantees delivery.",
  onUnconfirmedLabel: "When unconfirmed",
  onUnconfirmedHint: "What to do when delivery cannot be confirmed.",
  onUnconfirmedOption_keep: "Keep for retry (recommended)",
  onUnconfirmedOption_discard: "Discard",
  clockIconStyleLabel: "Clock icon style",
  clockIconStyleHint: 'Display style of the schedule status icon in the sidebar. "Auto" follows the DSH version: official stroke on 0.3.0+, modern stroke on 0.2.x, classic dot matrix on 0.1.x.',
  clockIconStyleOption_auto: "Auto (recommended)",
  clockIconStyleOption_official: "Official stroke (DSH 0.3.0+)",
  clockIconStyleOption_modern: "Modern stroke (DSH 0.2.x)",
  clockIconStyleOption_classic: "Classic dot matrix (DSH 0.1.x)",
  buttonPlacementLabel: "Button position",
  buttonPlacementHint: 'Which side of the composer tool row holds the clock button. "Right" is the default, just before the model selector; "left" joins the plus control and the permission/mode chips. The switch applies immediately, no page reload needed.',
  buttonPlacementOption_right: "Right (before the model selector, default)",
  buttonPlacementOption_left: "Left (with the plus control and mode chips)",
  progressBarStyleLabel: "Progress bar style",
  progressBarStyleHint: "Controls the look of the reminder progress bars above the composer. Official sync matches the host progress bar (8px rounded track, with the official sheen while active unless reduced motion is on); Classic keeps the previous pill track. Applies immediately.",
  progressBarStyleOption_official: "Official sync (default)",
  progressBarStyleOption_classic: "Classic (pill track)",
  steerRiskGuarded: "⚠ May be swallowed when it collides with turn start; delivery confirmation is on, so an undelivered reminder is kept and can be retried.",
  steerRiskUnguarded: "⚠ May be swallowed when it collides with turn start, and the reminder will NOT be kept (delivery confirmation is off).",
  discardRisk: "⚠ Unconfirmed reminders are removed from the list — silent loss becomes possible again.",
  overriddenLabel: "Overridden",
  resetLabel: "Reset",
  invalidLabel: "Please enter a valid number.",
  invalidTimeLabel: "Use 24-hour HH:mm format.",
  save: "Save",
  saving: "Saving…",
  discard: "Discard",
  saveFailed: "Save failed, please try again.",
  loading: "Loading…",
  unavailable: "Settings unavailable.",
  sectionDisplayToggle: "Settings entry",
  showInSettings: "Show in settings",
  showInSettingsHint: "Show this plugin's settings page in the settings dialog (refresh to take effect)",
  helpAria: "{label} information"
};
var settingsDicts = {
  zh: zh2,
  en: en2,
  ja: settings_ja_default,
  es: settings_es_default,
  fr: settings_fr_default,
  de: settings_de_default,
  ru: settings_ru_default,
  pt: settings_pt_default
};
function mergedFor(localeId) {
  return { ...schedDicts[localeId], ...settingsDicts[localeId] };
}

// src/client/styles.ts
var STYLE_ID = "dsh-later-styles";
var COMPONENTS = [
  /* ==================== 输入行容器 ==================== */
  ".ss-sched-row { display: inline-flex; align-items: center; gap: 4px; flex: none; }",
  "",
  /* 胶囊成对（契约 §5 / #238）：宿主从 0.1.2-rc.1 起有一条全局规则
     `@supports (corner-shape: superellipse(1.5)) { *, *::before, *::after { corner-shape: var(--dsw-corner-shape) } }`，
     它把所有圆角改成 1.5 超椭圆 —— 有效半径无上限的胶囊两端会被压成方角。
     `corner-shape` 不继承，所以每条这样的规则都要在**自己块内**写 `corner-shape: round`
     退出那条全局规则（写块外等于没写）。round 本就是该属性的初始值：不支持的引擎忽略它，
     支持的引擎回到圆角，即逐字对齐而非视觉修复。 */
  /* ==================== ⏰ 按钮（输入框右侧工具按钮） ==================== */
  /* 对齐官方 `ScheduleCatalogAction.module.css:.trigger`：28×28、静止 tertiary、
     悬停升 secondary + interactive-bg-hover（官方那颗的 hover 也包在媒体查询里）。 */
  ".ss-sched-btn {",
  "  display: inline-grid; place-items: center; width: 28px; height: 28px;",
  "  border: none; border-radius: 999px; corner-shape: round; cursor: pointer; padding: 0;",
  "  color: var(--dsw-alias-label-tertiary); background: transparent;",
  "  transition: background var(--ds-transition-duration-fast) var(--ds-ease-in-out);",
  "}",
  "@media (hover: hover) {",
  "  .ss-sched-btn:hover:not(:disabled) { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-interactive-bg-hover); }",
  "}",
  ".ss-sched-btn:focus-visible {",
  "  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px;",
  "}",
  ".ss-sched-btn:disabled {",
  "  cursor: default; color: var(--dsw-alias-label-dimmed); opacity: 0.4;",
  "}",
  ".ss-sched-btn.ss-active {",
  "  background: var(--dsw-alias-interactive-bg-active);",
  "}",
  "",
  /* ==================== 待发送提醒 dock（像素级对齐 QueueDock；行内保留 boss 进度条） ==================== */
  /* 外壳几何与 QueueDock .dock 一致（含负下边距贴住 composer 栈）。 */
  ".ss-dock-root {",
  "  box-sizing: border-box; flex: none;",
  "  width: calc(100% - var(--dsh-composer-side-clearance) - var(--dsh-composer-side-clearance)",
  "    - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset));",
  "  max-width: calc(var(--dsh-composer-card-max-width) - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset));",
  "  margin: 0 auto calc(0px - var(--dsh-composer-stack-gap) - 3px);",
  "  padding: 0 var(--dsh-composer-dock-inset);",
  "}",
  /* 面板与 QueueDock .panel 一致：顶部圆角 + 两层伪元素——::before 铺 menu 底（含毛玻璃），
     ::after 画描边并留底边开口，与宿主 panel:before / panel:after 一一对应（issue #32）。 */
  ".ss-dock-body {",
  "  position: relative; overflow: hidden; width: 100%; padding: 2px 0;",
  "  isolation: isolate;",
  "  border-radius: var(--dsw-radius-lg, 16px) var(--dsw-radius-lg, 16px) 0 0;",
  "  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);",
  "  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);",
  "}",
  ".ss-dock-body::before {",
  "  z-index: -1; border-radius: inherit; background: var(--dsw-specific-menu);",
  "  backdrop-filter: var(--dsw-menu-backdrop-filter); content: '';",
  "  position: absolute; inset: 0; pointer-events: none;",
  "}",
  /* 描边独立一层（宿主同款拆法）：粗细用 .5px，与宿主的 alias-border-l1 hairline 对齐；
     留底边开口，让面板与 composer 卡片视觉上接成一体。 */
  ".ss-dock-body::after {",
  "  border: .5px solid var(--dsw-alias-border-l1); border-bottom: none;",
  "  border-radius: inherit; content: '';",
  "  pointer-events: none;",
  "  position: absolute; inset: 0;",
  "}",
  /* 管子接缝：判据从「上面那条是不是宿主队列条」（#41 嗅探宿主 QueueDock 的私有属性）换成「我在
     dock 栈里排第几」。选择器只依赖 [data-slot]（渲染器给每个插槽出口的公开标记）与我们自己的
     .ss-dock-root，与邻居是谁无关。唯一事实来源 docs/notes/dock-stack-contract.md §2：下面三条逐字照抄。
     次序只是 A→B 的阅读因果、不承载优先级：A 改 .ss-dock-root 的 margin-bottom、B 改 .ss-dock-body 的顶边，
     两者命中不同元素的不同声明、互不争优先级；能盖过基础规则靠的是特指度本身（基础规则 (0,1,0)、
     A (0,3,0)、B (0,4,0)，走 ::after 的那支 (0,4,1)）。机制没变：上段底边本就是「直角 + 开口」（panel
     的 :after 无 bottom 边），两段的侧描边在同一 x 上首尾相接、底色同为 --dsw-specific-menu，接缝处
     不存在任何一条线；-9px 重叠保留（与接 composer 同款消缝手法，勿"修平"）。solo 时
     attach-above 与 has-below 两个类都不挂，三条全不命中，单条 dock 逐像素不变。 */
  /* 为什么「位置」优于「邻居身份」（§1 三条理由）：① 耦合邻居身份——绑死在队列条一家的类名/属性上，
     它改属性、或上面换成 goal／todo／第三方 dock，判据就静默失效；② 答不上真正的问题——要表达的从来
     是「我上面还有东西」与「我是栈底」，邻居身份对了而位置不对时（上面是别的 dock）该方角仍是圆角，
     观感照样错；③ 规模不对——同一条插槽宿主自己占着 todo(0)/goal(10)/queue(20)，各家各画自己的壳：
     实测只有 queue 是 attach 式（margin:0 auto calc(0px - var(--dsh-composer-stack-gap) - 3px)），
     todo/goal 是 margin:0 auto 的浮卡。把「我是栈底」当隐含前提的是 queue 与我们（order: 30）两家，
     而没有任何 API 说谁是栈底 —— 上面多一条 dock 就悄悄翻转，补特例收不了口。回归矩阵见 #42；
     向宿主要 dock 栈契约（data-dock-attach 或共享壳导出）是上游那一半，另追 #43。 */
  /* 0.3.0 的条目包装层：渲染器给 list 插槽的每个条目套了
     <div data-slot-item style="display:contents">，我们的根不再是 [data-slot] 锚点的直接子元素，
     旧的 `> .ss-dock-root` 直接子代选择器与 `:first-child` / `:last-child` 全都静默失效。
     因此位置结论不再由 CSS 的兄弟伪类算，改由 `src/client/dock-stack.ts` 运行时在锚点下找
     包含我们的条目、跳过空包装层与 [data-slot-error] 崩溃锚点后测几何，落到两个类上：
     `.ss-dock-attach-above`（上方最近可见条目的 margin-bottom < 0）与 `.ss-dock-has-below`
     （下方还有可见条目）。选择器只用后代组合，旧代次直接子元素与新代次包装层都命中。 */
  /* fail-open 方向（刻意如此）：探测不到锚点或没有可见邻居时两个类都不挂，退回基础态（圆角顶 + 贴
     composer 的负边距，#41 之前的观感，接缝多一条描边），不会更糟——常见路径不依赖「选择器必须命中」。
     已知边界（§4）：① 上方条目渲染崩了（渲染器留 [data-slot-error] 空 div）时按不可见跳过，
     不再把方角顶硬接在空处（旧实现的已降级场景）；② 仍然耦合 [data-slot] 这一手出口 DOM——它比
     私有属性公开得多，但终归是结构耦合，真正的收口在宿主侧（#43）。另：接缝像素判据目前只在
     DPR=1 实测过，DPR=2 视网膜屏下的复测是遗留项 #62；本改动不动任何几何，对它既不利也不弊。 */
  /* A. 不是栈底 → 不再占「贴 composer」那个位置（负下边距收回 0） */
  '[data-slot="conversation.input.dock"] .ss-dock-root.ss-dock-has-below { margin-bottom: 0; }',
  /* B. 上面那条**确实是 attach 式**（负边距压上来）→ 本段才当管子的下段：顶边直角 + 无顶描边。
     issue #250：判据从 `:not(:first-child)`（只看「上面有没有东西」）改成 `.ss-dock-attach-above`
     —— 那个类由组件**运行时测出来**（上方最近可见条目的 margin-bottom < 0 ⇒ attach 式），理由与
     真机实测数据见 `ScheduleDock.tsx` 里 `dockStack` 那段注释。宿主同一个插槽上有 attach 式
     （queue，-9px）与浮卡（goal/todo，0px）两种壳，只看「有兄弟」会把浮卡也接成半根管子。 */
  '[data-slot="conversation.input.dock"] .ss-dock-root.ss-dock-attach-above .ss-dock-body { border-radius: 0; }',
  '[data-slot="conversation.input.dock"] .ss-dock-root.ss-dock-attach-above .ss-dock-body::after { border-top: none; }',
  ".ss-dock-header {",
  "  box-sizing: border-box; display: flex; align-items: center; gap: 10px;",
  "  width: 100%; height: 36px; padding: 4px 12px;",
  "  background: none; border: none; border-radius: var(--dsw-radius-md, 12px); cursor: pointer; text-align: left;",
  "  color: var(--dsw-alias-label-primary);",
  "}",
  ".ss-dock-header:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }",
  /* 交互期禁用态（issue #225）：宿主 `.header:disabled { cursor: default }` 逐字同形。
     折叠头在「正在编辑 / 命令在途」时被 `disabled={interactionActive}` 禁用，缺这条时游标仍是
     pointer —— 而那一瞬间游标恰好停在用户刚点的按钮上，形状不变会被读成「没点上」。 */
  ".ss-dock-header:disabled { cursor: default; }",
  ".ss-dock-lead { display: grid; place-items: center; color: var(--dsw-alias-label-tertiary); flex: none; }",
  ".ss-dock-count {",
  "  flex: auto; min-width: 0;",
  "  font-family: Inter, var(--dsw-font-family);",
  "  font-size: 13px; font-weight: 500; line-height: 24px;",
  "}",
  ".ss-dock-chevron { display: grid; place-items: center; width: 14px; height: 14px; color: var(--dsw-alias-label-tertiary); flex: none; }",
  /* 折叠态状态摘要（#31）：逐值对齐宿主 QueueDock 的 .status ——
     color/tertiary + --dsw-font-xs-13 + nowrap + flex:none。缺了它，摘要会按继承样式渲染，
     并在窄输入框下换行把 36px 的 header 顶高。 */
  ".ss-dock-status {",
  "  color: var(--dsw-alias-label-tertiary);",
  "  font: var(--dsw-font-xs-13);",
  "  white-space: nowrap; flex: none;",
  "}",
  /* P5 结论（集成核对表 §1 要求登记）：**已追平宿主的换图标**（issue #223）。
     这里原先写着「有意保留 rotate，chevron 上下对称、两种做法在展开态视觉一致，故属实现差异」
     —— 那个判断是错的。方向相反不等于对称：宿主折叠态画 Up、展开态画 Down
     （`QueueDock.tsx:185-187`），而插件恒用 Down + rotate(180deg) 翻出 Up，两个状态与宿主
     **都相反**。现改为条件图标（折叠 Up / 展开 Down），`.ss-dock-chevron.ss-open` 的
     `transform: rotate(180deg)` 随之删除，`.ss-dock-chevron` 只留容器几何。 */
  ".ss-dock-list {",
  "  margin: 0; padding: 0; list-style: none;",
  "  max-height: 180px; overflow-y: auto;",
  "}",
  /* 行几何：两行内容（时间/倒计时/正文 20px + gap 4px + 进度条 8px = 32px）要保持与宿主单行
     `.row` 相同的 36px 总高。竖直内边距是**上 0 / 下 4**：进度条是行的最后一个孩子，它下面
     只有 2px 呼吸位时看着「贴底边」（#42），把 36px 预算重新分配——上 0 + 32 + 下 4 = 36，
     行高与轨道高都不动，呼吸位回到 4px。classic 档条高 6px 时内容 30px + 4px = 34px，
     仍由 min-height: 36px 托住。横向 padding/gap 照宿主不变。 */
  ".ss-dock-row {",
  "  box-sizing: border-box; display: flex; align-items: center; gap: 10px;",
  "  width: 100%; min-height: 36px; padding: 0 5px 4px 12px; border-radius: var(--dsw-radius-md, 12px);",
  "}",
  ".ss-dock-row + .ss-dock-row { box-shadow: inset 0 1px 0 var(--dsw-alias-border-l1); }",
  /* QueueDock 的 preview 是单行文本；同位放「时间 · 倒计时 · 内容」+ boss 进度条（保留插件特性）。 */
  ".ss-dock-preview {",
  "  flex: auto; min-width: 0; display: flex; flex-direction: column; gap: 4px;",
  "  font: var(--dsw-font-xs-13); font-family: Inter, var(--dsw-font-family);",
  "}",
  ".ss-dock-row-line { display: flex; align-items: center; gap: 8px; min-width: 0; }",
  ".ss-dock-row-time { flex: none; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }",
  ".ss-dock-row-countdown { flex: none; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }",
  ".ss-dock-row-countdown.ss-due { color: var(--dsw-alias-state-warn-secondary); }",
  ".ss-dock-row-prompt {",
  "  flex: 1; min-width: 0; color: var(--dsw-alias-label-primary-dimmed);",
  "  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;",
  "}",
  /* ==================== 行首附件带（issue #38）====================
     取值逐条照抄宿主 QueueDock.module.css 的 .attachments / .thumb / .file /
     .fileIcon / .fileName / .fileSize。**位置也与宿主一致**：附件带是 .ss-dock-row
     的第一个子元素，在正文左侧同一行（原先独占正文下方一带，与头顶上的原生队列
     叠在一起时观感明显不是一族，故改回行首）。
     唯一保留的有意偏离：不抄宿主的 max-width:55% + overflow:hidden —— 那是给它
     单行正文让路的折中，代价是超出就**静默裁切**；我们改成可收缩 + 横向滚动，
     挤不下时用户能滚着看完，而不是永远看不见第 N 张。
     滚动条外观不用额外声明：.ss-dock-body 上已设 --dsh-scrollbar-thumb，子级继承。 */
  ".ss-dock-attachments {",
  "  display: flex; gap: 4px; min-width: 0; flex: 0 1 auto; flex-wrap: nowrap; overflow-x: auto;",
  "}",
  ".ss-dock-thumb {",
  "  flex: none; width: 24px; height: 24px; object-fit: cover;",
  "  border: .5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-xs, 4px);",
  "  background: var(--dsw-alias-bg-base);",
  "}",
  ".ss-dock-file {",
  "  box-sizing: border-box; display: inline-flex; align-items: center; gap: 4px;",
  "  flex: 0 180px; min-width: 74px; height: 24px; padding: 0 6px; overflow: hidden;",
  "  border: .5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm, 8px);",
  "  background: var(--dsw-alias-bg-base);",
  "}",
  ".ss-dock-file-icon { flex: none; width: 16px; height: 16px; display: inline-flex; }",
  ".ss-dock-file-name {",
  "  min-width: 0; color: var(--dsw-alias-label-primary-dimmed); font: var(--dsw-font-xs-13);",
  "  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;",
  "}",
  ".ss-dock-file-size { flex: none; white-space: nowrap; color: var(--dsw-alias-label-tertiary); font-size: 10px; }",
  /* 图片字节不可用时的退化 chip：与 .ss-dock-file 同形，只换个色档表明是异常。 */
  ".ss-dock-thumb-fallback { flex: 0 auto; max-width: 180px; }",
  ".ss-dock-thumb-fallback .ss-dock-file-name { color: var(--dsw-alias-label-tertiary); }",
  /* 超出 #37 每任务上限时的「+N」尾巴。 */
  ".ss-dock-more {",
  "  box-sizing: border-box; flex: none; display: inline-flex; align-items: center;",
  "  height: 24px; padding: 0 6px; font-size: 10px; color: var(--dsw-alias-label-tertiary);",
  "  border: .5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm, 8px);",
  "  background: var(--dsw-alias-bg-base);",
  "}",
  /* boss 血条（保留）：单根长管 + 等比分隔线（每段 1h）。 */
  /* 条外边距 -2/0/+2（#42 的定稿形态，docs/ui/42 的 F 档）：把条往上提 2px 吃进
     「文本↔条」的 gap（4→2），条下面补 2px（4→6）。行高 36 与轨道 8 都不动——
     0 + 20 + 2 + 8 + 6 = 36，预算闭合。负上边距不会叠到文本上：gap 还剩 2px。 */
  ".ss-dock-bars {",
  "  display: block;",
  "  margin: -2px 0 2px;",
  "}",
  ".ss-dock-bar {",
  "  position: relative; height: 6px; border-radius: 999px; corner-shape: round; overflow: hidden;",
  "  background: var(--dsw-alias-interactive-bg-hover);",
  "  --ss-bar-divider: color-mix(in srgb, var(--dsw-alias-label-primary) 35%, transparent);",
  "}",
  ".ss-dock-bars-compact .ss-dock-bar { height: 4px; }",
  ".ss-dock-bar-fill {",
  "  position: relative; z-index: 1;",
  "  height: 100%; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-brand-primary);",
  /* 活动期的推进由 CSS 动画驱动（见 ScheduleDock 的 fillStyle）：
     旧实现是「每秒 tick 改一次宽度 + transition 补间」，1 分钟任务每秒跳约 8px，
     肉眼可见锯齿。改为动画后由合成器逐帧插值，真 60fps 且零重渲染。
     这里**不保留** transition: width —— 它与动画叠加会造成双重补间、反而更抖。 */
  /* 极短任务/早期暂停时进度比接近 0：给最小可见宽度，且 active 与 paused 同一规则，
     避免暂停前后保底阈值不一致导致条长跳变。 */
  "  min-width: 10px;",
  "}",
  /* 进度推进：CSS 动画线性推进（替代「每秒 tick 改宽度 + transition 补间」）。
     参数由 JS 注入 --ss-bar-duration / --ss-bar-delay：
     duration 固定为完整窗口（否则每次 tick 都改变参数、浏览器会重启动画）；
     delay 为 -(已过去) 的负值（把播放头定位到绝对相位，重挂载后不归零）。
     JS 侧只传变量、不写 animationName 简写，避免覆盖这里的声明。
     注意此处**不带** :not(.ss-paused)：暂停态另有 animation: none 覆盖。 */
  ".ss-dock-bar-fill {",
  "  animation-name: ss-dock-bar-progress;",
  "  animation-duration: var(--ss-bar-duration, 3600s);",
  "  animation-delay: var(--ss-bar-delay, 0ms);",
  "  animation-timing-function: linear;",
  "  animation-fill-mode: forwards;",
  "  animation-iteration-count: 1;",
  "}",
  "@keyframes ss-dock-bar-progress { from { width: 0%; } to { width: 100%; } }",
  "@media (prefers-reduced-motion: reduce) {",
  /* 无障碍：关掉逐帧推进。此时 animation-fill-mode 会让宽度停在起始值(0)，
     故由 JS 侧改走静态 width 路径（见 ScheduleDock 的 prefersReducedMotion）。 */
  "  .ss-dock-bar-fill { animation: none !important; }",
  "}",
  /* 暂停态（classic 档沿用 P1：不额外加样式；官方同步档的剩余段斜纹见下）。
     暂停 = 原条 + 完全静止：不叠加斜纹/冰封/阻塞头，也不改底色、不变色。
     状态由「动 / 静」对比表达——进行中进度条在推进，暂停时停住。
     注意：**不额外叠流动纹理**。先前误把"进行中加流光"当作 P1 的一部分实现，
     但那不在 P1 定义内（P1 原文：暂停 = 原条 + 静止，不加任何纹理），已移除。
     只保留下面这行防御：万一动画因故残留，暂停时必须停住。
     （几何与保底宽度沿用 .ss-dock-bar-fill 的公共规则，故暂停前后长度一致。） */
  ".ss-dock-row.ss-paused .ss-dock-bar-fill {",
  "  animation: none;",
  "}",
  "@media (prefers-reduced-motion: reduce) {",
  "  .ss-dock-row:not(.ss-paused) .ss-dock-bar-fill { animation: none; background: var(--dsw-alias-brand-primary); }",
  "}",
  ".ss-dock-row.ss-paused .ss-dock-row-countdown { color: var(--dsw-alias-label-tertiary); }",
  ".ss-dock-row.ss-paused .ss-dock-row-time,",
  ".ss-dock-row.ss-paused .ss-dock-row-prompt { color: var(--dsw-alias-label-secondary); }",
  /* 分隔线：absolute 跨整个 bar 画 N-1 条等比竖线，渲染在 fill 之前（fill 用 z-index:1 盖住「已填充段」上的刻度）。 */
  ".ss-dock-bar-divider {",
  "  position: absolute; inset: 0; pointer-events: none;",
  "  background-repeat: no-repeat;",
  "}",
  /* 官方同步档（默认）：轨道几何 / 描边 / 底色与宿主 `.timeline-progress` 同步
     （timeline.css:92 轨道、:168 border-box、:179 dock 内高 8px），非暂停行带官方流光
     （timeline.css:105-106）。上面 classic 原块原样保留，本组只靠根元素
     `data-bar-style="official"` 覆盖，档位由设置 `progressBarStyle` 决定、即时生效。
     官方没有紧凑档：本组选择器特指度 (0,3,0) 压过 `.ss-dock-bars-compact .ss-dock-bar`
     的 (0,2,0)，紧凑 dock 同样画 8px。corner-shape 改回跟随宿主全局 token
     （`--dsw-corner-shape` = superellipse(1.5)），不再由本插件写 round 退出。
     底色取 `bg-base` 而非官方非分段轨道的 `bg-layer-1`：官方 dock 默认分段（timeline.css:98），
     未完成段是 `data-part=pending`，底色正是 `bg-base`（深色下近黑）；我们的剩余段就是轨道本身，
     只有同用 `bg-base` 才与官方那条「黑的部分」一致——`bg-layer-1` 在深色下是灰的（35,35,36），
     与 dock 面几乎同色。 */
  '.ss-dock-root[data-bar-style="official"] .ss-dock-bar {',
  "  box-sizing: border-box; height: 8px;",
  "  border: .5px solid var(--dsw-alias-border-l1); border-radius: 8px;",
  "  background: var(--dsw-alias-bg-base);",
  "  corner-shape: var(--dsw-corner-shape, round);",
  "}",
  '.ss-dock-root[data-bar-style="official"] .ss-dock-bar-fill {',
  "  border-radius: inherit; corner-shape: var(--dsw-corner-shape, round);",
  "}",
  /* 流光逐字照抄官方 timeline.css:105-106：100deg 扫光、3s 线性循环；
     只给非暂停行（含 overdue——它在排队等会话空闲，仍属活动阶段），暂停行维持静止。
     reduced-motion 下停掉（官方 timeline.css:354 同口径）。 */
  "@keyframes ss-dock-bar-flow { to { transform: translateX(100%); } }",
  '.ss-dock-root[data-bar-style="official"] .ss-dock-row:not(.ss-paused) .ss-dock-bar-fill::after {',
  "  content: ''; position: absolute; inset: 0;",
  "  background: linear-gradient(100deg, transparent 15%, color-mix(in srgb, var(--dsw-alias-bg-base) 35%, transparent) 50%, transparent 85%);",
  "  transform: translateX(-100%);",
  "  animation: ss-dock-bar-flow 3s linear infinite;",
  "}",
  "@media (prefers-reduced-motion: reduce) {",
  '  .ss-dock-root[data-bar-style="official"] .ss-dock-row:not(.ss-paused) .ss-dock-bar-fill::after { animation: none !important; }',
  "}",
  /* 暂停行的剩余段（轨道）借用官方分段进度条 `data-part=blocked` 的斜纹纹理
     （timeline.css:99：`repeating-linear-gradient(135deg, color-mix(label-secondary 22%, bg-base)
     0 3px, bg-base 3px 6px)`），静态不滚动，与「暂停 = 停下」的语义一致；填充仍是已过段
     （brand-primary）、暂停动画仍为 none，`prefers-reduced-motion` 下纹路本就不动。
     只作用于官方同步档的轨道：classic 档保持 P1「原条 + 静止」不叠纹理。 */
  '.ss-dock-root[data-bar-style="official"] .ss-dock-row.ss-paused .ss-dock-bar {',
  "  background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 22%, var(--dsw-alias-bg-base)) 0 3px, var(--dsw-alias-bg-base) 3px 6px);",
  "}",
  /* 动作区间距 = 宿主 `.actions` 的 `gap: 8px`（issue #224）。曾写成 10px，与同一行的
     `.ss-dock-row`/`.ss-dock-header` 的 10px 混为一谈 —— 那两处宿主也是 10px，只有动作区是 8px。
     真机量值：插件 `getComputedStyle(actions).gap` 曾为 `10px`，宿主 `QueueDock.module.css` 为 8px。 */
  ".ss-dock-actions { display: flex; align-items: center; gap: 8px; flex: none; }",
  /* 动作按钮的 tooltip 用 primitives 的 Tooltip（issue #29）：气泡样式与层级由它自带，
     这里不再定义——原先自研气泡的类名、包装层与淡入 keyframes 一并删除。 */
  ".ss-dock-action {",
  "  corner-shape: round; /* 宿主 .action 显式声明了这条。注意 round 本就是该属性的初始值，",
  "   所以这是逐字对齐而非视觉修复：不支持的引擎忽略它，支持的引擎结果不变。 */",
  "  display: grid; place-items: center; width: 28px; height: 28px; padding: 0; flex: none;",
  "  border: none; border-radius: 999px; background: none; cursor: pointer;",
  "  color: var(--dsw-alias-label-tertiary);",
  "}",
  /* hover 底必须包在 `@media (hover: hover)` 里（issue #228），与宿主 `.action:hover:not(:disabled)`
     同形。裸的 `:hover` 在触屏上会被一次点按同时满足，底色残留到下一次点到别处为止 —— 看起来像
     按钮卡在 hover 态。桌面端看不出差别，所以常规回归与截图都发现不了。
     只包这一条：`.ss-dock-action` 的 `:focus-visible` / `:disabled` 不受影响。 */
  "@media (hover: hover) {",
  "  .ss-dock-action:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }",
  "}",
  ".ss-dock-action:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }",
  ".ss-dock-action:disabled { cursor: default; opacity: 0.45; }",
  /* 插话完成态：QueueDock 无此态，用成功色做轻提示（叠加 disabled 半透明）。 */
  ".ss-dock-action-steer.ss-done { color: var(--dsw-alias-state-success-primary); }",
  ".ss-dock-steer-err {",
  "  color: var(--dsw-alias-state-warn-secondary); font-size: 12px; line-height: 16px;",
  "}",
  /*
   * 投递未确认提示：条目被宿主保留（未写 dispatch），行仍在台上。
   * 与普通错误（纯文字）区分：它不是一个"失败"，而是"结果未知且可挽回"，
   * 语气应是提示而非报错，故给浅底 + 边框 + 可点的重试。
   */
  ".ss-dock-steer-warn {",
  "  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;",
  "  margin-top: 4px; padding: 4px 8px; border-radius: 6px;",
  "  font-size: 12px; line-height: 16px;",
  "  color: var(--dsw-alias-state-warn-secondary);",
  "  background: color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 12%, transparent);",
  "  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 32%, transparent);",
  "}",
  ".ss-dock-steer-retry {",
  "  margin-left: auto; padding: 1px 8px; border-radius: 5px; cursor: pointer;",
  "  font: inherit; font-size: 12px;",
  "  color: var(--dsw-alias-state-warn-secondary);",
  "  background: color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 18%, transparent);",
  "  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 38%, transparent);",
  "}",
  "@media (hover: hover) {",
  "  .ss-dock-steer-retry:hover { background: color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 28%, transparent); }",
  "}",
  /* 行内编辑框：逐条对齐官方 primitives 的 `InlineEditor.module.css` 的 `.editor`
     （0.2.2-rc.5 实测：box-sizing border-box、flex 1 1 auto、min-width 0、margin 0、
     min-height 28px、max-height 127px、padding 3px 8px、.5px 描边 border-l4、
     radius-sm、bg-base、label-primary、font-xs-13、overflow-y auto、resize none）。
     高度**不写死**：官方把 clamp 放在 min/max-height，JS 回填的自适应高度才不会被固定
     值顶死；到 max-height 之后 textarea 自己滚动。
     没有 `:disabled` 规则 —— 官方编辑器从不 disabled，提交在途由动作按钮表达
     （宿主 `QueueDock.tsx:246/257` 同样的分工）。 */
  ".ss-dock-edit-input {",
  "  box-sizing: border-box; flex: 1 1 auto; min-width: 0; margin: 0;",
  "  min-height: 28px; max-height: 127px; padding: 3px 8px; overflow-y: auto;",
  "  font: var(--dsw-font-xs-13); font-family: Inter, var(--dsw-font-family);",
  "  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);",
  "  border: .5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-sm, 8px);",
  "  outline: none; resize: none;",
  "}",
  ".ss-dock-edit-input:focus { border-color: var(--dsw-alias-state-business-primary); }",
  /* 行内错误：**不能**用 `flex-basis: 100%` —— `.ss-dock-row` 没有 flex-wrap，
     100% 的 basis 落不到第二行，反而会把编辑器挤歪（旧写法的真实缺陷）。
     改成宿主 GoalBar 编辑条里同位置 `.error` 的形状：占剩余空间、单行省略。
     取色用 `state-error-primary`（GoalBar 同款），不再用 secondary。 */
  ".ss-dock-edit-err {",
  "  flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;",
  "  color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 20px;",
  "}",
  "",
  /* ==================== 面板 ==================== */
  /*
   * 抬升面逐项对齐官方 PickerPopover（@deepseek-ai/dsh-client-ui-schedule 的
   * PickerPopover.module.css + primitives MenuSurface.module.css）：
   *   背景 --dsw-menu-surface-fill（带透明度的菜单面）+ blur(40px) 毛玻璃
   *   描边走主题的 --dsw-elevation-stroke（0 0 0 .5px），而不是手写 1px ——
   *     0.5px 描边是高分屏下的正确细线，1px 在 1x 上过重、在 2x 上又发虚。
   *   阴影 --dsw-elevation-prominent（含描边层，不是第二套阴影）。
   *   圆角 16px = --dsw-radius-lg（官方面板同一档；旧的 12px 是 --dsw-radius-md）。
   *   z-index 1100 = 官方浮层档（旧的 101 是自造值，排在 dock 之下）。
   *
   * ⚠️ 勿再引入 --dsw-shadow-lv3 / --dsw-alias-border-inverted：那是更早设计代次的
   *    token，混用会让面板在浅色/深色下都偏离官方观感（issue #24）。
   */
  ".ss-backdrop {",
  "  position: fixed; inset: 0; z-index: 1099; background: transparent;",
  "}",
  /*
   * ## 抬升面 token 的分界线：0.1.7-rc.2
   *
   * 两个 token 的出现代次不同（逐代扫宿主前端 css 实测）：
   *
   * | token | 从哪一代开始有 | 谁缺 |
   * |---|---|---|
   * | `--dsw-menu-surface-fill` | **0.1.7-rc.2** | 0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 |
   * | `--dsw-menu-backdrop-filter` | 0.1.7-rc.1 | 0.1.2-rc.1 / 0.1.5-rc.3 |
   *
   * 缺 token 时 `background: var(--dsw-menu-surface-fill)` 是**无效声明**——不是"取到透明"，
   * 是整条被丢弃，面板连兜底背景都没有，于是**全透明**，底下的 dock 文字直接透上来
   * （0.1.2-rc.1 的 12 代截图里肉眼可见）。缺 backdrop-filter 则无害得多：拿不到毛玻璃而已。
   *
   * 所以三条定位相关声明都给兜底：`background` 是
   * `var(新, var(老, 字面量))` 三级；两个 `backdrop-filter` 用 `none`（它是合法值，
   * 缺 token 时就是"不模糊"，与新一代上有模糊的差异属于该代的观感上限）。
   *
   * 教训记在这里：UI 面的"面板打开了"不等于"面板长得对"。这条是靠 12 代截图逐张看出来的，
   * 判据（`panelOpened === true`）当时是绿的。
   *
   * ## 定位三档（见 src/client/primitives-compat.ts 的 PANEL_ANCHOR_BACKEND）：
   *   · hook（0.2.2-rc.2 之前）：宿主把 left/top 写成行内值，这里的 auto 只为兜住首帧；
   *   · css-anchor（0.2.2-rc.2 起）：anchored 的行内值 top + height 参与布局，**必须**给
   *     height，否则 `top` 是确定的、高度是 auto，两条都满足时 `bottom` 不产生约束，
   *     面板会从 top 往下铺满而不是贴着锚点往上长；
   *   · static（两者皆无）：只有 `bottom` 起作用。
   */
  ".ss-panel {",
  "  position: fixed; top: auto; left: auto; bottom: auto; z-index: 1100;",
  "  box-sizing: border-box; display: flex; flex-direction: column;",
  "  width: min(340px, calc(100vw - 24px));",
  "  padding: 12px;",
  /* 双层兜底，理由见 `.ss-panel` 规则上方的「抬升面 token 的分界线」。 */
  "  background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-layer-2, #fff));",
  "  backdrop-filter: var(--dsw-menu-backdrop-filter, none);",
  "  -webkit-backdrop-filter: var(--dsw-menu-backdrop-filter, none);",
  "  border: 0; border-radius: var(--dsw-radius-lg, 16px);",
  "  box-shadow: var(--dsw-elevation-prominent);",
  /* 描边与阴影同变量：--dsw-elevation-prominent 自身含 --dsw-elevation-stroke，
     这里只需给 stroke 颜色。官方 schedule/input-trigger/subagent 三个包一致取 l1。 */
  "  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);",
  "  color: var(--dsw-alias-label-secondary);",
  "  font-size: 12px; line-height: 20px; font-family: var(--dsw-font-family);",
  "}",
  /* 上面三档共处一条规则：行内值优先，CSS 只负责「没被行内覆盖时」的缺省。 */
  ".ss-panel-header {",
  "  display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;",
  "}",
  ".ss-panel-title {",
  "  font-weight: 500; font-size: 13px;",
  "  display: inline-flex; align-items: center; gap: 6px;",
  "  color: var(--dsw-alias-label-primary);",
  "}",
  ".ss-panel-close {",
  "  width: 24px; height: 24px; border: none; background: transparent;",
  "  cursor: pointer; color: var(--dsw-alias-label-tertiary);",
  "  border-radius: 999px; corner-shape: round; display: grid; place-items: center; padding: 0;",
  "}",
  "@media (hover: hover) {",
  "  .ss-panel-close:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); }",
  "}",
  ".ss-panel-close:focus-visible {",
  "  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px;",
  "}",
  "",
  /* ==================== 快捷芯片（单视图，无 tab） ==================== */
  ".ss-quick-grid {",
  "  display: grid; grid-template-columns: 1fr 1fr; gap: 6px;",
  "}",
  /* 几何对齐官方 `Button.module.css` 的 `.sm` + `.outline`：28px 高、`padding: 0 10px`、
     `radius-sm`；描边走官方那套「0.5px 透明边框 + inset 阴影画线」——fractional 宽度下
     inset 阴影才不断线。选中态（`.ss-active`）是本插件自有语义，官方 outline 没有。 */
  ".ss-quick-chip {",
  "  height: 28px; padding: 0 10px;",
  "  border: 0.5px solid transparent;",
  "  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);",
  "  border-radius: var(--dsw-radius-sm, 8px);",
  "  background: transparent; color: var(--dsw-alias-label-secondary);",
  "  cursor: pointer; font-size: 12px; line-height: 18px; font-family: var(--dsw-font-family);",
  "  transition: color var(--ds-transition-duration-fast) var(--ds-ease-in-out),",
  "              border-color var(--ds-transition-duration-fast) var(--ds-ease-in-out),",
  "              background var(--ds-transition-duration-fast) var(--ds-ease-in-out);",
  "}",
  "@media (hover: hover) {",
  "  .ss-quick-chip:hover { color: var(--dsw-alias-label-primary); box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-label-dimmed); }",
  "}",
  ".ss-quick-chip.ss-active {",
  "  background: var(--dsw-alias-interactive-bg-active);",
  "  color: var(--dsw-alias-brand-primary);",
  "  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-brand-primary);",
  "}",
  ".ss-quick-chip:focus-visible {",
  "  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px;",
  "}",
  ".ss-custom-row {",
  "  display: flex; gap: 6px; margin-top: 8px;",
  "}",
  ".ss-custom-row .ss-input { flex: 1; min-width: 0; }",
  ".ss-tasklist-head { margin-top: 10px; }",
  "",
  /* ==================== 表单字段 ==================== */
  /* 对齐官方 fields.module.css：column 布局、label 在上 13px/500，字段间无分隔线 */
  ".ss-field {",
  "  display: flex; flex-direction: column; gap: 6px; padding: 12px 0;",
  "}",
  /* 对齐官方 `fields.module.css:.input`：34px 高、`padding: 0 12px`、`border-l4`、`radius-md`。
     **不写 `flex`**：官方那条也没有。字段容器是纵向 flex，`flex: 1` 等于 `flex-basis: 0%`
     作用在高度上，会把定高压成内容高（实测 19px）—— 之前靠 `min-height: 36px` 挡着才没塌，
     换成 `height` 就露出来了。需要撑满的那一行有自己的 `.ss-custom-row .ss-input { flex: 1 }`。 */
  ".ss-input {",
  "  height: 34px; padding: 0 12px;",
  "  border: .5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md, 12px);",
  "  background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary);",
  "  font: inherit; font-size: 13px; line-height: 1.5;",
  "  flex: none; min-width: 0; width: 100%; box-sizing: border-box;",
  "}",
  ".ss-input:focus-visible {",
  "  outline: none; border-color: var(--dsw-alias-state-business-primary);",
  "}",
  ".ss-input:disabled { color: var(--dsw-alias-label-tertiary); cursor: default; }",
  ".ss-input.ss-inputInvalid { border-color: var(--dsw-alias-state-error-primary); }",
  "",
  /* 自绘枚举下拉（时钟图标风格：选项里要画图标预览，原生 <option> 放不了 SVG）。 */
  ".ss-select { position: relative; }",
  ".ss-select-trigger {",
  "  display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; cursor: pointer;",
  "}",
  ".ss-select-trigger:disabled { cursor: default; }",
  ".ss-select-value { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }",
  ".ss-select-valueText { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
  ".ss-select-chevron { flex: none; color: var(--dsw-alias-label-tertiary); transition: transform var(--ds-transition-duration-fast) var(--ds-ease-in-out); }",
  ".ss-select-chevronOpen { transform: rotate(180deg); }",
  /* 不透明底：菜单紧贴表单字段，透出下面一行的文字会读不清（与 .ss-input 同款底）。 */
  /*
   * 卡片材质与放置对齐官方 `Menu.module.css` 的 `.list`（issue #244 第二批，裁决为 B：
   * 只对齐材质与放置，不动 listbox 语义、不牺牲示意图预览）：
   *  - `--dsw-elevation-stroke-color: border-l1` —— 不提就继承 `:root` 的 `l4`，于是这张卡的
   *    描边比 app 里任何菜单都浅，是这一处最明显的「不像同一族」；
   *  - 底色**不跟随**官方的半透明材质（理由见规则里的注释：贴表单字段会透字）；
   *  - 滚动条按官方口径重绑 l2（抬升面上用基面 thumb 会在菜单上显得突兀）；
   *  - `max-height` + `overflow-y`：行数多或视口窄时不再溢出视口（原来完全没有）。
   * 有意保留：`left/right: 0` 的贴触发器宽度（官方是 `min-width: 144px` 的固定下限），
   * 以及 `gap: 2px` 的行距 —— 本卡的行是示意图 + 文字，与纯文字菜单行不同。
   */
  /* 位置由组件按触发器矩形现算（portal 到 body + `position: fixed`），这几条规则里
     不再写 absolute 的 top/left/right —— fixed 坐标会被 `right: 0` 拉回触发器右侧。 */
  ".ss-select-menu {",
  "  z-index: 1100;",
  "  display: flex; flex-direction: column; gap: 2px; padding: 4px;",
  "  box-sizing: border-box;",
  "  max-height: min(240px, calc(100dvh - 24px)); overflow-y: auto;",
  "  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);",
  "  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2, var(--dsw-alias-interactive-bg-hover));",
  "  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2, var(--dsw-alias-interactive-bg-hover));",
  /* **底色保持不透明**（有意与官方 `.list` 的半透明材质分开）：
     官方菜单浮在被压暗的面上，半透明只是「透出那层暗底」；本卡紧贴表单字段，底下是密集
     正文与开关，半透明底会把下一行文字透上来叠字（实测截图可见「未确认时」压在选项文字上）。
     而且 `backdrop-filter` 不是哪里都渲染：headless shell 的渲染管线直接跳过它，那时半透明
     剩余的就只有「透字」，`@supports` 判为真也救不回来。
     对齐的是**描边、滚动条、max-height、放置**这几项 —— 它们没有这种副作用。 */
  "  background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2, #fff));",
  "  border-radius: var(--dsw-radius-md, 12px);",
  "  box-shadow: var(--dsw-elevation-prominent);",
  "}",
  ".ss-select-option {",
  "  display: flex; align-items: center; gap: 8px; width: 100%; box-sizing: border-box;",
  "  padding: 8px 10px; border: none; background: none; cursor: pointer; text-align: left;",
  "  color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.5;",
  "  border-radius: var(--dsw-radius-sm, 8px);",
  "}",
  "@media (hover: hover) {",
  '  .ss-select-option:hover, .ss-select-option[data-active="true"] { background: var(--dsw-alias-interactive-bg-hover); }',
  "}",
  '.ss-select-option[aria-selected="true"] { font-weight: 500; }',
  ".ss-select-option:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }",
  ".ss-select-optionText { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
  ".ss-select-check { flex: none; color: var(--dsw-alias-label-primary); }",
  "@media (prefers-reduced-motion: reduce) { .ss-select-chevron { transition: none; } }",
  /* 下拉选项内的示意图（设置卡其余枚举）：都用宿主 token，不引入新语义色。 */
  ".ss-pv-bar {",
  "  display: inline-block; flex: none; width: 64px; height: 8px; box-sizing: border-box;",
  "  border: .5px solid var(--dsw-alias-border-l1); border-radius: 8px;",
  "  background: var(--dsw-alias-bg-base); overflow: hidden;",
  "}",
  ".ss-pv-barFill { display: block; height: 100%; width: 55%; border-radius: inherit; background: var(--dsw-alias-brand-primary); }",
  '.ss-pv-bar[data-bar-style="classic"] {',
  "  height: 6px; border: none; border-radius: 999px; corner-shape: round;",
  "  background: var(--dsw-alias-interactive-bg-hover);",
  "}",
  ".ss-pv-bubble {",
  "  position: relative; display: inline-flex; flex: none; align-items: center; justify-content: center;",
  "  width: 64px; height: 28px; color: var(--dsw-alias-label-tertiary);",
  "}",
  ".ss-pv-bubbleBody {",
  "  width: 36px; height: 14px; box-sizing: border-box; border-radius: 7px;",
  "  background: var(--dsw-alias-interactive-bg-hover); border: .5px solid var(--dsw-alias-border-l2);",
  "}",
  ".ss-pv-bubbleMark { position: absolute; display: inline-flex; top: 50%; transform: translateY(-50%); }",
  '.ss-pv-bubble[data-marker="left"] .ss-pv-bubbleMark,',
  '.ss-pv-bubble[data-marker="hover"] .ss-pv-bubbleMark { left: 2px; }',
  '.ss-pv-bubble[data-marker="hover"] .ss-pv-bubbleMark { opacity: 0.35; }',
  '.ss-pv-bubble[data-marker="meta"] .ss-pv-bubbleBody { transform: translateY(4px); }',
  '.ss-pv-bubble[data-marker="meta"] .ss-pv-bubbleMark { top: 0; left: 50%; transform: translate(-50%, 0); }',
  '.ss-pv-bubble[data-marker="off"] .ss-pv-bubbleMark { display: none; }',
  ".ss-pv-composer {",
  "  display: inline-flex; flex: none; align-items: center; gap: 4px;",
  "  width: 64px; height: 20px; box-sizing: border-box; padding: 0 4px;",
  "  border: .5px solid var(--dsw-alias-border-l2); border-radius: 6px;",
  "  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-tertiary);",
  "}",
  ".ss-pv-composerField { flex: 1; height: 8px; border-radius: 4px; background: var(--dsw-alias-interactive-bg-hover); }",
  ".ss-pv-composerClock { flex: none; }",
  '.ss-pv-composer[data-placement="left"] { flex-direction: row-reverse; }',
  ".ss-pv-row {",
  "  display: inline-flex; flex: none; align-items: center; gap: 4px;",
  "  width: 64px; height: 20px; box-sizing: border-box; padding: 0 4px;",
  "  border: .5px solid var(--dsw-alias-border-l2); border-radius: 6px;",
  "  background: var(--dsw-alias-bg-base);",
  "}",
  ".ss-pv-rowDot { flex: none; width: 5px; height: 5px; border-radius: 6px; corner-shape: round; background: var(--dsw-alias-label-dimmed); }",
  ".ss-pv-rowLabel { flex: 1; height: 6px; border-radius: 3px; background: var(--dsw-alias-interactive-bg-hover); }",
  ".ss-pv-rowBadge { display: inline-flex; flex: none; color: var(--dsw-alias-state-business-primary); }",
  '.ss-pv-row[data-presence="off"] .ss-pv-rowBadge { display: none; }',
  "",
  /* ==================== 任务列表 ==================== */
  ".ss-tasks { max-height: 160px; overflow-y: auto; margin-bottom: 8px; }",
  ".ss-task {",
  "  display: flex; align-items: center; gap: 8px; padding: 5px 6px;",
  "  border-radius: 4px; font-size: 12px;",
  "  transition: background var(--ds-transition-duration-fast) var(--ds-ease-in-out);",
  "}",
  "@media (hover: hover) {",
  "  .ss-task:hover { background: var(--dsw-alias-interactive-bg-hover); }",
  "}",
  ".ss-dot { width: 6px; height: 6px; border-radius: 999px; corner-shape: round; flex: none; }",
  ".ss-dot.scheduled { background: var(--dsw-alias-brand-primary); }",
  ".ss-dot.overdue { background: var(--dsw-alias-label-secondary); }",
  ".ss-dot.delivered { background: var(--dsw-alias-state-success-primary); }",
  ".ss-dot.cancelled { background: var(--dsw-alias-label-dimmed); }",
  ".ss-task-main { flex: 1; min-width: 0; }",
  ".ss-task-time { color: var(--dsw-alias-label-tertiary); font-size: 11px; }",
  ".ss-task-prompt {",
  "  color: var(--dsw-alias-label-primary);",
  "  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;",
  "}",
  ".ss-task.cancelled .ss-task-prompt,",
  ".ss-task.cancelled .ss-task-time {",
  "  text-decoration: line-through; color: var(--dsw-alias-label-dimmed);",
  "}",
  ".ss-task-del {",
  "  flex: none; width: 20px; height: 20px; border: none; background: transparent;",
  "  cursor: pointer; color: var(--dsw-alias-label-tertiary);",
  "  border-radius: 6px; display: grid; place-items: center; padding: 0;",
  "  opacity: 0;",
  "  transition: opacity var(--ds-transition-duration-fast) var(--ds-ease-in-out),",
  "              background var(--ds-transition-duration-fast) var(--ds-ease-in-out),",
  "              color var(--ds-transition-duration-fast) var(--ds-ease-in-out);",
  "}",
  "@media (hover: hover) {",
  "  .ss-task:hover .ss-task-del { opacity: 1; }",
  "  .ss-task-del:hover { background: var(--dsw-alias-interactive-bg-hover-danger); color: var(--dsw-alias-state-error-secondary); }",
  "}",
  ".ss-task-del:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); opacity: 1; }",
  ".ss-empty {",
  "  color: var(--dsw-alias-label-tertiary); text-align: center;",
  "  padding: 10px 0; font-size: 12px;",
  "}",
  "",
  /* ==================== 底部操作栏 ==================== */
  /* 对齐官方按钮规格：radius 8、padding 5px 14px、13px、disabled opacity .4 */
  ".ss-footer { display: flex; gap: 8px; align-items: center; }",
  ".ss-confirm {",
  "  flex: 1; appearance: none; border: 1px solid transparent; border-radius: var(--dsw-radius-md, 12px);",
  "  padding: 5px 14px; cursor: pointer;",
  "  background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-3);",
  "  font-size: 13px; line-height: 1.5;",
  "  transition: background var(--ds-transition-duration-fast) var(--ds-ease-in-out);",
  "  font-family: var(--dsw-font-family);",
  "}",
  "@media (hover: hover) {",
  "  .ss-confirm:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }",
  "}",
  ".ss-confirm:disabled { opacity: 0.4; cursor: default; }",
  ".ss-confirm:focus-visible {",
  "  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px;",
  "}",
  "",
  /* ==================== 错误提示 ==================== */
  /* 对齐官方：纯文字色、无背景色块；hint 12px */
  ".ss-error {",
  "  color: var(--dsw-alias-state-error-primary); font-size: 12px;",
  "  line-height: 1.5; margin: 0;",
  "}",
  ".ss-hint { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 1.5; margin: 0; }",
  "",
  /* ==================== 侧栏会话行「定时状态」badge（docs/ui/09 路线 B） ==================== */
  /* 紫为定时专属（浅深通用，对白/深底对比均 ≥3:1）；urgent/overdue 复用宿主 warn/error 别名。 */
  ".ss-presence { display: inline-flex; flex: none; color: #8b5cf6; }",
  ".ss-presence-beside { margin-left: 4px; }",
  "",
  /* ── 旧版点阵时钟（classic） ── */
  ".ss-presence rect { fill: currentColor; }",
  ".ss-presence .ss-presence-ring { opacity: 0.8; animation: ss-presence-breathe 2.4s var(--ds-ease-in-out, ease-in-out) infinite; }",
  ".ss-presence .ss-presence-hand { opacity: 1; }",
  '.ss-presence[data-state="urgent"] .ss-presence-ring { animation-name: ss-presence-pulse; animation-duration: 0.9s; }',
  '.ss-presence[data-state="overdue"] .ss-presence-ring { animation: none; }',
  "",
  /*  新版描边时钟（modern）— 对齐 DSH 官方 spinner 样式 ── */
  /* 双环：track 恒定为底（给出「总窗口」的视觉参照），prog 是从 12 点起的进度弧。
     无从算进度时 JS 把 prog 置为 display:none —— 此时视觉与改造前的单环完全一致。 */
  ".ss-presence .ss-clock-track {",
  "  fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round;",
  "  opacity: 0.25; animation: ss-clock-breathe 2.4s var(--ds-ease-in-out, ease-in-out) infinite;",
  "}",
  ".ss-presence .ss-clock-prog {",
  "  fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round;",
  "  opacity: 1; transition: stroke-dashoffset 0.5s var(--ds-ease-in-out, ease-in-out);",
  "}",
  ".ss-presence .ss-clock-hand { stroke: currentColor; stroke-width: 2; stroke-linecap: round; }",
  ".ss-presence .ss-clock-hand-h { opacity: 1; }",
  ".ss-presence .ss-clock-hand-m { opacity: 0.85; }",
  /* ── 官方描边时钟（official）— 对齐 DSH 0.3.0 clock-outline 的 16 体系 ── */
  /* 通用 .ss-clock-* 规则给的是 modern 的 2 单位圆头描边；official 覆盖为 1px、平头指针，
     进度弧保持圆头（与演示页一致）。描边粗细在 SVG 上另有 vector-effect="non-scaling-stroke"，
     所以 14px 渲染时仍是实打实的 1px。三态颜色与动画沿用上面的通用规则。 */
  '.ss-presence[data-icon="official"] .ss-clock-track { stroke-width: 1; stroke-linecap: butt; }',
  '.ss-presence[data-icon="official"] .ss-clock-prog { stroke-width: 1; }',
  '.ss-presence[data-icon="official"] .ss-clock-hand { stroke-width: 1; stroke-linecap: butt; fill: none; }',
  /* urgent 只脉冲底环：进度弧承载确定信息，跟着闪会让比例不可读。 */
  '.ss-presence[data-state="urgent"] .ss-clock-track { animation-name: ss-clock-pulse; animation-duration: 0.9s; }',
  '.ss-presence[data-state="overdue"] .ss-clock-track { animation: none; opacity: 1; }',
  "",
  /* ── 三态颜色 ── */
  '.ss-presence[data-state="urgent"] { color: var(--dsw-alias-state-warn-secondary); }',
  '.ss-presence[data-state="overdue"] { color: var(--dsw-alias-label-secondary); }',
  "",
  /* ── 动画关键帧 ── */
  "@keyframes ss-presence-breathe { 0%, 100% { opacity: 0.65; } 50% { opacity: 1; } }",
  "@keyframes ss-presence-pulse { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }",
  "@keyframes ss-clock-breathe { 0%, 100% { opacity: 0.65; } 50% { opacity: 1; } }",
  "@keyframes ss-clock-pulse { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }",
  "@media (prefers-reduced-motion: reduce) {",
  "  .ss-presence .ss-presence-ring { animation: none; }",
  "  .ss-presence .ss-clock-track { animation: none; }",
  /* 减少动效：进度弧的位移过渡也一并停，避免"进度自己在爬"的观感。 */
  "  .ss-presence .ss-clock-prog { transition: none; }",
  "}",
  "",
  /* ==================== 悬浮卡片状态行增补（issue #4） ==================== */
  /* 与宿主 .hoverStatus 行严格同构。宿主 StateDot 实测结构（dsh-client-ui-primitives
     的 ._dot_* 运行时样式，10×10 relative + ::before 10px/inset:0 + ::after 6px/inset:2px，
     两层同色 → 视觉直径约 8px）：本插件按下述同样的双层写法自绘，避免复用其构建期 hash
     类名（_dot_xxxxxx_n 不稳定，宿主升级会静默失效）。
     颜色跟随宿主语义色板，不引入插件专属色——文案已说明是定时提醒，点不必再承担
     「区分来源」的职责；混入第五种颜色反而与宿主 warning 语义撞车。
  
     颜色一律引宿主 token（issue #241 已把此前的硬编码色值全部换掉）：
       - 行文字与状态点基础色 → --dsw-static-neutral-bluish-400（两主题都 = #adb2b8）；
       - urgent → --dsw-alias-state-warn-primary（两主题都 = amber-500 = #f59e0b）；
       - overdue → --dsw-alias-label-secondary（中性灰）：到点只表示「等待当前长轮次或
         会话空闲后发送」，不是失败，不再用 error 红色（长轮次运行中提醒 overdue 数小时
         会把正常等待误报成错误）。
  
     ⚠️ 四处都写了 `var(--token, #原值)` 的**兜底值**：这些 alias token 在最早几代宿主
     里可能不存在，缺兜底时整条声明会被丢弃、颜色回落到继承正文色（那比色差严重得多）。
     守护断言见 tests/styles-ghost-tokens.test.ts（"只许做兜底值"）。 */
  ".ss-hover-status {",
  "  display: flex; align-items: center; gap: 8px;",
  "  color: var(--dsw-static-neutral-bluish-400, #adb2b8); font-size: 12px; line-height: 20px;",
  "}",
  /* 状态点：宿主同款双层结构。关键——::before 是 10% 透明度的**光晕**，
     不是实心外环；::after 才是 6px 实心核心。若 ::before 不设 opacity，
     它会盖住核心并渲染成 10px 实心圆（比宿主明显偏大偏实）。 */
  ".ss-hover-status-dot {",
  "  position: relative; display: block; flex: none;",
  "  width: 10px; height: 10px;",
  "  color: var(--dsw-static-neutral-bluish-400, #adb2b8);",
  "}",
  /* 官方 `StateDot.module.css` 只有一层：`::after { inset: 20% }`（10px 盒上等于 2px）。
     早先那圈 `::before { inset: 0; opacity: .1 }` 光晕从 0.1.7-rc.1 起就不在官方壳里了，
     留着等于在**每一代**宿主上都多画一圈。 */
  ".ss-hover-status-dot::after {",
  '  content: ""; position: absolute; border-radius: 50%; corner-shape: round; background: currentColor;',
  "  inset: 2px;",
  "}",
  /* 语义映射（对齐宿主 done/ongoing/warning/error 四态色值）：
     scheduled → ongoing 灰（中性：已排期，无紧迫性）
     urgent    → warning 琥珀（≤5min 即将触发）
     overdue   → error 红（已到期，等待会话空闲发送） */
  '.ss-hover-status[data-state="urgent"] .ss-hover-status-dot { color: var(--dsw-alias-state-warn-primary, #f59e0b); }',
  '.ss-hover-status[data-state="overdue"] .ss-hover-status-dot { color: var(--dsw-alias-label-secondary, #adb2b8); }',
  "",
  /* ==================== 设置页（定时提醒表单） ==================== */
  /* 视觉对齐官方 SettingsForm（dsh-client-ui-primitives）：裸表单，无卡片容器，
     字段按 section 分组，每组有标题，底部保存按钮。类名统一 ss- 前缀。 */
  ".ss-settings-form {",
  "  display: flex; flex-direction: column;",
  "}",
  /* Section 分组（对齐官方 AZSXYW_section 结构） */
  ".ss-section {",
  "  padding: 16px 0;",
  "}",
  ".ss-section-heading {",
  "  margin: 0; font-size: 13px; font-weight: 600; line-height: 1.5;",
  "  color: var(--dsw-alias-label-primary);",
  "}",
  ".ss-section-fields {",
  "  display: flex; flex-direction: column;",
  "}",
  /* 可折叠段（`collapsible: true`，目前只有「外观」）。
     它和常开段长得一样的旧形态，收起时只是一行弱化标题、展开后 7 个字段也没有边界，
     用户看不出「这是一组包含多项的折叠段」。现在参照官方 FoldSection（标题 label-primary
     + 下挂字段）与设置卡面（settings-card-fill / stroke，老代次缺 token 时退回
     bg-layer-2 / border-l4）把它围成一层轻卡片：
     - 折叠头与常开段标题同级（13px/600、label-primary），右侧给一项数摘要（12px、
       label-tertiary），收起时也能看出里面有几项；
     - 展开后字段区顶部加一条细线，把「头」与「这一组字段」分成两截；
     - 卡面与折叠头共用 radius token（老代次缺 token 时靠兜底值，不会变直角）；
     - 悬停才给 interactive-bg-hover 底色，触屏上不残留 hover；
     - 箭头默认 opacity .65、悬停到 1、展开 rotate(180deg)。 */
  ".ss-sectionCollapsible {",
  "  margin: 16px 0; padding: 4px;",
  "  border: .5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l4));",
  "  border-radius: var(--dsw-radius-md, 12px);",
  "  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-2));",
  "}",
  ".ss-section-toggle {",
  "  appearance: none; width: 100%; font: inherit; background: none; border: 0; text-align: left;",
  "  cursor: pointer; display: flex; align-items: center; gap: 8px;",
  "  color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 600;",
  "  line-height: 24px; padding: 6px 8px; border-radius: var(--dsw-radius-sm, 8px);",
  "  transition: background-color 100ms ease;",
  "}",
  "@media (hover: hover) {",
  "  .ss-section-toggle:hover { background: var(--dsw-alias-interactive-bg-hover); }",
  "  .ss-section-toggle:hover .ss-section-chevron { opacity: 1; }",
  "}",
  ".ss-section-toggle:focus-visible {",
  "  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));",
  "  outline-offset: -2px;",
  "}",
  ".ss-section-toggleText { min-width: 0; }",
  ".ss-section-toggleMeta {",
  "  margin-left: auto; flex: none;",
  "  color: var(--dsw-alias-label-tertiary); font-size: 12px; font-weight: 400; line-height: 18px;",
  "}",
  ".ss-section-chevron {",
  "  color: inherit; opacity: 0.65; flex: none;",
  "  transition: transform 160ms ease, opacity 100ms ease;",
  "}",
  ".ss-section-chevronOpen { transform: rotate(180deg); }",
  /* 展开后的字段区要与折叠头文字左对齐：卡面 4px + 折叠头 8px = 12px，正文补 8px；
     顶部细线把「折叠头」与「这一组字段」在卡内分成两截。 */
  ".ss-sectionCollapsible .ss-section-fields { padding: 0 8px 4px; margin-top: 4px; border-top: .5px solid var(--dsw-alias-border-l1); }",
  "@media (prefers-reduced-motion: reduce) {",
  "  .ss-section-toggle, .ss-section-chevron { transition: none; }",
  "}",
  /* 紧凑字段并排（对齐官方 hF0LTq_limits 网格：两等宽列、间距 16px） */
  /*
   * ⚠️ `[hidden]` 必须**显式**压回 `display: none`。
   *
   * 浏览器对 `[hidden]` 的默认样式是 `display: none`，但它的优先级只是**元素类型选择器**
   * 那一档；上面 `.ss-section-fields { display: flex }` 是类选择器，优先级更高，
   * 于是 `hidden` 属性形同虚设——DOM 上 `body.hidden === true`、视觉上字段全在。
   *
   * 这个坑只在真机暴露：测试断言的是 `props.hidden === true`（属性确实设对了），
   * 而截图里外观段明明是「折叠」态却列出全部 6 个字段。所以规则得补在这里，
   * 而不是靠「记得把 hidden 加进 props」。
   */
  ".ss-section-fields[hidden] {",
  "  display: none;",
  "}",
  ".ss-section-fieldsGrid {",
  "  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px;",
  "}",
  /* 帮助按钮（对齐官方 _helpButton_：24×24、radius 8px、12px 圆圈问号图标） */
  ".ss-help-btn {",
  "  width: 24px; height: 24px; padding: 0; flex: none;",
  "  display: inline-flex; align-items: center; justify-content: center;",
  "  background: none; border: none; border-radius: 8px; cursor: pointer;",
  "  color: var(--dsw-alias-label-tertiary);",
  "}",
  "@media (hover: hover) {",
  "  .ss-help-btn:hover, .ss-help-btnOpen { color: var(--dsw-alias-label-secondary); }",
  "}",
  ".ss-help-btn:focus-visible {",
  "  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px;",
  "}",
  /* 展开后的说明区（对齐官方 _help_：12px / 1.6 行高、顶部 10px、次级文字色） */
  ".ss-help {",
  "  margin: 0; padding: 10px 0 0; font-size: 12px; line-height: 1.6;",
  "  color: var(--dsw-alias-label-secondary);",
  "}",
  ".ss-help p { margin: 0; }",
  /* Toggle 行（对齐官方子智能体插件的开关行：label 左 + switch 右） */
  ".ss-toggle-row {",
  "  display: flex; align-items: center; justify-content: space-between;",
  "  gap: 16px;",
  "}",
  ".ss-toggle-label {",
  "  flex: 1; min-width: 0; font-size: 13px; font-weight: 500; line-height: 1.5;",
  "  color: var(--dsw-alias-label-primary);",
  "}",
  /* 开关：轨道与 thumb 都按官方 Switch.module.css 取值（issue #241、#244）。
     - 轨道未勾选态是官方 `border-l3`（半透明凹槽），不是模块底色 bg-module-platform；
       勾选态取官方 `brand-primary`：浅色 #0f1115（近黑）/ 深色 #f9fafb（近白），
       即「黑/白实心胶囊」。此前用 state-business-primary 是蓝色胶囊，与官方不是配色微差
       而是两种观感（#244 修掉）。
     - thumb **不是**固定白色：默认（勾选态）取 `label-primary-foreground`，
       未勾选态由 `[aria-checked="false"]` 覆盖取 `switch-thumb`。深色主题下两者
       分别是 #0f1115（近黑）与 #adb2b8（灰），只有浅色主题才都是 #fff。
     各处都带兜底：这些 alias 在最早几代宿主里可能缺失，裸 token 会让整条声明失效。
     兜底一律取浅色主题的值（与其他兜底的取值口径一致）。 */
  ".ss-toggle-switch {",
  "  position: relative; width: 36px; height: 20px; flex: none;",
  "  background: var(--dsw-alias-border-l3, rgba(0, 0, 0, .12)); border-radius: 999px; corner-shape: round;",
  "  cursor: pointer; transition: background var(--ds-transition-duration-fast) var(--ds-ease-in-out);",
  "  border: none; padding: 0;",
  "}",
  /* 勾选态轨道：官方 `.switch[aria-checked='true']` 用 brand-primary（近黑/近白实心胶囊）。
     带兜底取浅色值 #0f1115（契约 §2/§7「无裸 token」）。 */
  '.ss-toggle-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary, #0f1115); }',
  ".ss-toggle-switch::after {",
  '  content: ""; position: absolute; top: 2px; left: 2px;',
  "  width: 16px; height: 16px; border-radius: 999px; corner-shape: round;",
  "  background: var(--dsw-alias-label-primary-foreground, #fff); transition: transform var(--ds-transition-duration-fast) var(--ds-ease-in-out);",
  "}",
  /* 顺序与官方一致：基础规则给勾选态，`[aria-checked="false"]` 覆盖未勾选态。 */
  '.ss-toggle-switch[aria-checked="false"]::after { background: var(--dsw-alias-switch-thumb, #fff); }',
  '.ss-toggle-switch[aria-checked="true"]::after { transform: translateX(16px); }',
  /* 禁用态：官方 `.switch:disabled` 是 opacity .5（插件此前为 .4，见 #244）。 */
  ".ss-toggle-switch:disabled { opacity: 0.5; cursor: default; }",
  ".ss-toggle-switch:focus-visible {",
  "  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px;",
  "}",
  ".ss-toggle-description {",
  "  margin: 0; padding: 0 0 12px; font-size: 12px; line-height: 1.6;",
  "  color: var(--dsw-alias-label-secondary);",
  "}",
  ".ss-label-group {",
  "  display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0;",
  "}",
  ".ss-card-fieldHead { align-items: center; gap: 8px; display: flex; }",
  ".ss-card-label {",
  "  min-width: 0; color: var(--dsw-alias-label-primary); flex: 1;",
  "  font-size: 13px; font-weight: 500; line-height: 1.5;",
  "}",
  ".ss-card-badges { align-items: center; gap: 8px; display: inline-flex; }",
  ".ss-card-badge {",
  "  white-space: nowrap; background: var(--dsw-alias-bg-module-platform);",
  "  color: var(--dsw-alias-label-secondary); border-radius: 999px; corner-shape: round;",
  "  padding: 1px 8px; font-size: 11px; font-weight: 500; line-height: 17px;",
  "}",
  ".ss-card-reset {",
  "  font: inherit; color: var(--dsw-alias-label-secondary); cursor: pointer;",
  "  background: none; border: none; padding: 0; font-size: 12px; line-height: 1.5;",
  "}",
  "@media (hover: hover) {",
  "  .ss-card-reset:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }",
  "}",
  ".ss-card-reset:disabled { cursor: default; }",
  ".ss-card-invalid { color: var(--dsw-alias-state-error-primary); margin: 0; font-size: 12px; line-height: 1.5; }",
  /*
   * 选项风险提示（steer 可能被回合启动吞掉 / discard 会让静默丢失复活）。
   * 常驻显示而非 tooltip：这几项配置的后果是"静默失败"，藏在悬浮提示里等于没有。
   */
  ".ss-card-risk {",
  "  margin: 6px 0 0; padding: 6px 9px; border-radius: 6px;",
  "  font-size: 12px; line-height: 1.55;",
  "  color: var(--dsw-alias-state-warn-secondary);",
  "  background: color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 12%, transparent);",
  "  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 30%, transparent);",
  "}",
  /*
   * 联动锁说明（§6.3：maxPromptChars 因「允许长文本」关闭而不可编辑）。
   * 与 .ss-card-risk 区分：那是**后果警告**（会静默丢数据），故用 warn 色 + 底色框；
   * 这里只是「为什么现在不能改」的中性说明，用次级文字色、无底色，避免把
   * 一个正常状态渲染成像是出错了。常驻而非 tooltip：disabled 控件上的 title
   * 在多数浏览器里不触发，等于没有提示。
   */
  ".ss-card-gate {",
  "  margin: 0; font-size: 12px; line-height: 1.5;",
  "  color: var(--dsw-alias-label-tertiary);",
  "}",
  ".ss-card-footer {",
  "  justify-content: flex-start; align-items: center; gap: 8px;",
  "  padding-top: 16px; display: flex;",
  "}",
  ".ss-card-failed {",
  "  min-width: 0; color: var(--dsw-alias-state-error-primary); flex: 1; margin: 0;",
  "  font-size: 12px; line-height: 1.5;",
  "}",
  ".ss-card-discard, .ss-card-save {",
  "  appearance: none; font: inherit; cursor: pointer;",
  "  border: 1px solid transparent; border-radius: var(--dsw-radius-md, 12px);",
  "  padding: 5px 14px; font-size: 13px; line-height: 1.5;",
  "}",
  ".ss-card-discard { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); background: none; }",
  "@media (hover: hover) {",
  "  .ss-card-discard:hover:not(:disabled) { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-dimmed); }",
  "}",
  ".ss-card-save { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-3); }",
  "@media (hover: hover) {",
  "  .ss-card-save:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }",
  "}",
  ".ss-card-discard:disabled, .ss-card-save:disabled { opacity: 0.4; cursor: default; }",
  ".ss-card-discard:focus-visible, .ss-card-save:focus-visible {",
  "  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px;",
  "}",
  /* Section Beta 徽标（对齐官方 Tag tone="info" 样式：无 border、10% 背景透明度） */
  ".ss-section-beta {",
  "  display: inline-flex; align-items: center;",
  "  padding: 1px 8px; margin-left: 8px;",
  "  font-size: 11px; font-weight: 500; line-height: 17px;",
  "  color: var(--dsw-alias-state-business-primary);",
  "  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);",
  "  border-radius: 999px; corner-shape: round; white-space: nowrap;",
  "}",
  /* ==================== 定时消息气泡标记（issue #112） ==================== */
  /* issue #19：不再接管整行，只在官方 userRow 的 renderFactorySlot 输出外叠一层。 */
  ".ss-later-main { display: flex; align-items: flex-start; justify-content: flex-end; gap: 8px; width: 100%; }",
  /* meta：标记文案 + 官方气泡栈纵排；宽度吃满 userRow，官方 userStack 的 82% 上限口径不变。 */
  ".ss-later-meta-col { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; width: 100%; }",
  /* left / hover：气泡左外侧的钟。margin-top 由组件按附件行高度现算（默认 13px）。 */
  ".ss-later-mark { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; margin-top: 13px; color: var(--dsw-alias-label-tertiary); }",
  "@media (hover: hover) {",
  "  .ss-later-mark:hover { color: var(--dsw-alias-label-secondary); }",
  "}",
  /* meta：气泡上方一行 12px 文案；16px 行高 + 6px 间距 - 4px 负边距 = 总高 +18px。 */
  ".ss-later-meta { display: flex; align-items: center; gap: 6px; align-self: flex-end; margin-bottom: -4px; font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }",
  ".ss-later-meta svg { width: 13px; height: 13px; }",
  /* hover：默认隐形，行悬停 / 聚焦淡入；触屏没有 hover，常显。 */
  '.ss-later-mark[data-ss-hover="1"] { opacity: 0; transition: opacity 120ms ease; }',
  "@media (hover: hover) {",
  '  :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]):hover .ss-later-mark[data-ss-hover="1"], :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]):focus-within .ss-later-mark[data-ss-hover="1"] { opacity: 1; }',
  "}",
  '@media (hover: none) { .ss-later-mark[data-ss-hover="1"] { opacity: 1; } }',
  /* 时钟现在可聚焦（openOnClick 固定气泡要靠 `:focus-within` 维持可见性），
     所以要有契约 §4 那种焦点环，否则点下去没有任何视觉反馈。 */
  ".ss-later-mark:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; border-radius: 4px; }",
  '@media (prefers-reduced-motion: reduce) { .ss-later-mark[data-ss-hover="1"] { transition: none; } }',
  /* 悬浮说明交给官方 `Tooltip`（issue #244 的第二批）：
     `.ss-later-mark[data-tip]:hover::after` / `::before` 那套自绘气泡已删 —— 它被关在消息行
     的层叠上下文里（`z-index: 3`）、`nowrap` 无 max-width，长文案会跑出可视区；官方 `Tooltip`
     带 portal、翻转、换行与延迟，且 dock 那边本来就在用它。代价是丢箭头与自研投影
     （`docs/ui/37` §6 那条登记随之作废）。 */
  /* ==================== 到点提醒的唤醒行（issue #19 问题二） ==================== */
  /*
   * 规格对齐官方 `TurnTriggerNodeView` 的 `.root` / `.header` / `.title` / `.time`
   * （issue #20 报的四处不齐已补齐）：
   *  - 边框 0.5px + `border-l1`、圆角 `radius-xl`、背景 `turn-trigger-bg`：本来就同值；
   *  - **颜色档位**：官方常态是 `label-tertiary`、悬停才升 `label-secondary`，且
   *    `.icon { color: inherit }` 让图标与文字同色。旧写法把悬停档写死成常态、图标
   *    又单独定成 tertiary，等于永久停在 hover 态且图文不同色；
   *  - **hover**：官方 `.root:hover` 换 `turn-trigger-bg-hover` + 100ms 过渡，并用
   *    `prefers-reduced-motion` 关掉。缺了它这行就少了「曾是张可展开卡片」的暗示；
   *  - **时刻**：官方把 `HH:mm` 靠右（`margin-left: auto`）并用 `--dsw-font-xxs-12`，
   *    正文占满左侧；旧写法把时刻混进正文、跟正文字号走；
   *  - **行高**：官方 `.title` 不设 `line-height`（继承正文）。硬编 22px 会在用户把
   *    正文字号调大时挤行 —— `calc(Npx + delta)` 那个写法官方只用在 secondary 档。
   *
   * 有意保留的一处偏离：`radius-xl` 带 `20px` 兜底（官方没带）。#227 的口径一样 ——
   * 老代次一个 radius token 都没有，不带兜底就全变直角（见 dock-official-css 看守）。
   */
  ".ss-later-reminder { min-width: 0; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-xl, 20px); background: var(--dsw-alias-turn-trigger-bg, var(--dsw-alias-markdown-code-block)); transition: background-color 100ms ease; }",
  /* hover 底包在 `@media (hover: hover)` 里（#228：触屏点完底色残留）。 */
  "@media (hover: hover) { .ss-later-reminder:hover { background: var(--dsw-alias-turn-trigger-bg-hover, var(--dsw-alias-interactive-bg-hover)); } }",
  "@media (prefers-reduced-motion: reduce) { .ss-later-reminder, .ss-later-reminder-header { transition: none; } }",
  /**
   * 头部是 `<button>`，与官方 `.header` 逐项同形：`gap: 10px`、`padding: 12px 16px`、
   * 常态 `label-tertiary`、hover 升 `label-secondary`、`user-select: none`。
   * **标题恒为单行**（`nowrap` + 省略号）是这一条的关键：官方的全文只进折叠体，
   * 行内永远不会被长文本撑成多行（早先那版会把图标挤到第二行）。
   */
  ".ss-later-reminder-header { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 16px; border: 0; background: none; color: var(--dsw-alias-label-tertiary); transition: color 100ms ease; font: inherit; text-align: left; cursor: pointer; -webkit-user-select: none; user-select: none; }",
  "@media (hover: hover) { .ss-later-reminder-header:hover { color: var(--dsw-alias-label-secondary); } }",
  ".ss-later-reminder-icon { display: inline-flex; flex: none; color: inherit; }",
  ".ss-later-reminder-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--dsh-content-font-size, 14px); }",
  ".ss-later-reminder-time { flex: none; margin-left: auto; color: inherit; font: var(--dsw-font-xxs-12); }",
  ".ss-later-reminder-chevron, .ss-later-reminder-chevronOpen { flex: none; color: inherit; }",
  ".ss-later-reminder-chevronOpen { transform: rotate(180deg); }",
  /* 展开体与官方 `.body` / `.content` 同值：左内距 40px 对齐图标列，全文区 240px 可滚。 */
  ".ss-later-reminder-body { padding: 0 16px 12px 40px; }",
  ".ss-later-reminder-content { max-height: 240px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--dsw-alias-label-secondary); font: var(--dsw-font-xxs-12); }"
].join("\n");
function injectStyles() {
  if (typeof document === "undefined") return () => void 0;
  if (document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`) !== null) {
    return () => void 0;
  }
  const tag = document.createElement("style");
  tag.dataset.plugin = "dsh-later";
  tag.dataset.pluginCss = STYLE_ID;
  tag.textContent = COMPONENTS;
  document.head.appendChild(tag);
  return () => {
    tag.remove();
  };
}

// src/client/presence.ts
var PRESENCE_URGENT_WINDOW_MS = 5 * 6e4;
function summarizeSchedules(schedules) {
  let nextAt;
  let progressFrom;
  let count = 0;
  let pausedCount = 0;
  for (const item of schedules ?? []) {
    const raw = item.scheduled_at ?? item.scheduledAt;
    if (raw === void 0) continue;
    const epoch = Date.parse(raw);
    if (!Number.isFinite(epoch)) continue;
    count += 1;
    if (item.status === "paused") {
      pausedCount += 1;
      continue;
    }
    if (nextAt === void 0 || epoch < nextAt) {
      nextAt = epoch;
      progressFrom = windowStartOf(item, epoch);
    }
  }
  if (count === 0) return { count: 0, pausedCount: 0 };
  return nextAt === void 0 ? { count, pausedCount } : { count, nextAt, pausedCount, ...progressFrom !== void 0 ? { progressFrom } : {} };
}
function windowStartOf(item, scheduledEpoch) {
  const explicit = toFiniteSeconds(item.window_seconds ?? item.windowSeconds);
  if (explicit !== void 0) return scheduledEpoch - explicit * 1e3;
  const afterSec = toFiniteSeconds(item.after_seconds ?? item.afterSeconds);
  const everySec = toFiniteSeconds(item.every_seconds ?? item.everySeconds);
  const span = item.kind === "every" ? everySec : afterSec ?? everySec;
  if (span !== void 0) return scheduledEpoch - span * 1e3;
  const created = toEpochMs(item.created_at) ?? toEpochMs(item.createdAt);
  if (created !== null) return created;
  return void 0;
}
function toFiniteSeconds(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : void 0;
}
function toEpochMs(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.length > 0) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
function progressOf(entry, now) {
  const { nextAt, progressFrom } = entry;
  if (nextAt === void 0 || progressFrom === void 0) return void 0;
  const span = nextAt - progressFrom;
  if (!(span > 0)) return void 0;
  const ratio = (now - progressFrom) / span;
  if (!Number.isFinite(ratio)) return void 0;
  return ratio <= 0 ? 0 : ratio >= 1 ? 1 : ratio;
}
function badgeStateFor(nextAt, now) {
  if (nextAt === void 0) return "scheduled";
  const diff = nextAt - now;
  if (diff <= 0) return "overdue";
  if (diff <= PRESENCE_URGENT_WINDOW_MS) return "urgent";
  return "scheduled";
}
function hoverScheduleStatus(entry, now, labels, strings, formatHhmm3, formatDate2) {
  const tone = badgeStateFor(entry.nextAt, now);
  if (entry.nextAt === void 0 && entry.pausedCount > 0) {
    const paused = strings.hoverSchedulePaused ?? strings.hoverScheduleOverdue;
    return { label: formatTemplate(paused, { n: entry.count }), tone };
  }
  if (tone === "overdue" || entry.nextAt === void 0) {
    return { label: formatTemplate(strings.hoverScheduleOverdue, { n: entry.count }), tone };
  }
  const time = relativeFireLabel(entry.nextAt, now, labels, formatHhmm3, formatDate2);
  return { label: formatTemplate(strings.hoverScheduleStatus, { n: entry.count, time }), tone };
}
var formatTemplate = formatPlaceholders;
function startOfDay(epoch) {
  const d = new Date(epoch);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function relativeFireLabel(nextAt, now, labels, formatHhmm3, formatDate2) {
  const diff = nextAt - now;
  if (diff <= 0) return labels.clock(formatHhmm3(nextAt));
  if (diff <= 6e4) return labels.imminent;
  if (diff < 36e5) return labels.minutes(Math.max(1, Math.round(diff / 6e4)));
  const dayDiff = Math.round((startOfDay(nextAt) - startOfDay(now)) / 864e5);
  const time = formatHhmm3(nextAt);
  if (dayDiff <= 0) return labels.hours(Math.max(1, Math.round(diff / 36e5)));
  if (dayDiff === 1) return labels.tomorrow(time);
  return labels.date(formatDate2(nextAt), time);
}

// src/client/schedule-summary.ts
var SCHEDULE_PROJECTION_KEY = "userSchedules";
function schedulesOfProjection(projectionValues) {
  const value = projectionValues?.[SCHEDULE_PROJECTION_KEY];
  if (typeof value !== "object" || value === null) return void 0;
  const schedules = value.schedules;
  return Array.isArray(schedules) ? schedules : void 0;
}
function buildScheduleSummary(source, now) {
  const summary = /* @__PURE__ */ new Map();
  for (const [sessionId, row] of Object.entries(source.byId)) {
    if (row === void 0) continue;
    const entry = summarizeSchedules(schedulesOfProjection(row.projectionValues));
    if (entry.count === 0) continue;
    summary.set(sessionId, { ...entry, state: badgeStateFor(entry.nextAt, now) });
  }
  return summary;
}
function sameScheduleSummary(a, b) {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [sessionId, left] of a) {
    const right = b.get(sessionId);
    if (right === void 0) return false;
    if (left.count !== right.count || left.pausedCount !== right.pausedCount || left.nextAt !== right.nextAt || left.progressFrom !== right.progressFrom || left.state !== right.state) {
      return false;
    }
  }
  return true;
}
var STATE_RANK = { scheduled: 0, urgent: 1, overdue: 2 };
function summarizeScheduleGroup(summary, sessionIds) {
  let sessions = 0;
  let count = 0;
  let pausedCount = 0;
  let nextAt;
  let state;
  for (const sessionId of sessionIds) {
    const entry = summary.get(sessionId);
    if (entry === void 0) continue;
    sessions += 1;
    count += entry.count;
    pausedCount += entry.pausedCount;
    if (entry.nextAt !== void 0 && (nextAt === void 0 || entry.nextAt < nextAt)) nextAt = entry.nextAt;
    if (state === void 0 || STATE_RANK[entry.state] > STATE_RANK[state]) state = entry.state;
  }
  return nextAt === void 0 ? { sessions, count, pausedCount, state } : { sessions, count, pausedCount, nextAt, state };
}

// src/client/schedule-facet.ts
var LATER_SCHEDULE_FACET_ID = "dsh-later.schedule";
var LATER_SCHEDULE_FACET_PROTOCOL = 1;
var GROUP_BADGE_SETTING_KEY = "showInGroupBadge";
function isGroupBadgeVisible(snapshot) {
  if (snapshot.status !== "ready") return true;
  const value = snapshot.value ?? {};
  return value[GROUP_BADGE_SETTING_KEY] !== false;
}
var LATER_SCHEDULE_FACET_ORDER = 10;
var FACET_TONE_COLOR = {
  info: "#8b5cf6",
  warn: "var(--dsw-alias-state-warn-secondary)",
  error: "var(--dsw-alias-state-error-primary)"
};
function facetIconColor(tone) {
  return tone === "warn" ? FACET_TONE_COLOR.warn : tone === "error" ? FACET_TONE_COLOR.error : FACET_TONE_COLOR.info;
}
var NO_SCHEDULES = /* @__PURE__ */ new Map();
function toneOfState(state) {
  return state === "urgent" ? "warn" : "info";
}
function pulseOfState(state) {
  return state === "overdue" || state === "urgent";
}
function foldLaterSchedule(snapshot, sessionIds) {
  const group = summarizeScheduleGroup(snapshot ?? NO_SCHEDULES, sessionIds);
  return {
    count: group.sessions,
    tone: toneOfState(group.state),
    pulse: pulseOfState(group.state),
    data: group
  };
}
function mergeLaterSchedule(a, b) {
  const state = moreUrgent(a.data.state, b.data.state);
  const nextAt = earliestNextAt(a.data.nextAt, b.data.nextAt);
  const group = nextAt === void 0 ? {
    sessions: a.data.sessions + b.data.sessions,
    count: a.data.count + b.data.count,
    pausedCount: a.data.pausedCount + b.data.pausedCount,
    ...state === void 0 ? {} : { state }
  } : {
    sessions: a.data.sessions + b.data.sessions,
    count: a.data.count + b.data.count,
    pausedCount: a.data.pausedCount + b.data.pausedCount,
    nextAt,
    ...state === void 0 ? {} : { state }
  };
  return { count: group.sessions, tone: toneOfState(state), pulse: pulseOfState(state), data: group };
}
function moreUrgent(a, b) {
  if (a === void 0) return b;
  if (b === void 0) return a;
  return STATE_RANK[b] > STATE_RANK[a] ? b : a;
}
function earliestNextAt(a, b) {
  if (a === void 0) return b;
  if (b === void 0) return a;
  return b < a ? b : a;
}
function laterScheduleFacetLabel(fold, word) {
  return word === "" ? "" : `${fold.count} ${word}`;
}

// src/client/group-status-facet.ts
var import_react2 = require("react");

// src/client/primitives-compat.ts
var import_react = require("react");
var primitives = __toESM(require("@deepseek-ai/dsh-client-ui-primitives"), 1);
function pick(name2) {
  return primitives[name2];
}
var hostUseAnchoredPosition = pick("useAnchoredPosition");
var hostUseDismissOnOutsidePointer = pick("useDismissOnOutsidePointer");
var missingHookWarned = false;
function warnMissingHook(name2) {
  if (missingHookWarned) return;
  missingHookWarned = true;
  try {
    console.warn(
      `dsh-later: 宿主 primitives 未导出 ${name2}，面板锚定/外部点击关闭降级为静态定位与遮罩关闭。这通常意味着宿主版本不在本插件已验证的代次表内（见 src/upstream-compat.ts 的 KERNEL_GENERATIONS）。`
    );
  } catch {
  }
}
var hasOfficialOutsideDismiss = hostUseDismissOnOutsidePointer !== void 0;
var hostUseAnchoredMaxHeight = pick("useAnchoredMaxHeight");
function resolvePanelAnchorBackend(host) {
  const source = symbolTagOf(host) === "Module" ? host.default ?? host : host;
  if (typeof source.useAnchoredPosition === "function") return "hook";
  if (typeof source.useAnchoredMaxHeight === "function") return "css-anchor";
  return "static";
}
function symbolTagOf(value) {
  return value[Symbol.toStringTag];
}
var PANEL_ANCHOR_BACKEND = resolvePanelAnchorBackend(
  primitives
);
function __panelAnchorProbeForTest(host) {
  return {
    backend: resolvePanelAnchorBackend(host),
    anchorName: PANEL_ANCHOR_NAME,
    panel: cssAnchorPositionStyle({ side: "top", gap: 4, margin: 12 }, false),
    trigger: cssAnchorPositionStyle({ side: "top", gap: 4, margin: 12 }, true)
  };
}
var PANEL_ANCHOR_NAME = "--dsh-later-sched-anchor";
var ANCHORED_MAX_HEIGHT_CAP = 560;
function cssAnchorPositionStyle(geo, trigger) {
  const name2 = PANEL_ANCHOR_NAME;
  const gap = `${geo.gap}px`;
  const margin = `${geo.margin}px`;
  if (trigger) return { anchorName: name2 };
  const anchored = geo.side === "top" ? { bottom: `max(${margin}, calc(anchor(top) + ${gap}))`, top: "auto" } : { top: `max(${margin}, calc(anchor(bottom) + ${gap}))`, bottom: "auto" };
  return {
    positionAnchor: name2,
    left: `max(${margin}, anchor(left))`,
    right: "auto",
    ...anchored
  };
}
function usePanelAnchorTriggerStyle() {
  return PANEL_ANCHOR_BACKEND === "css-anchor" ? cssAnchorPositionStyle({ side: "top", gap: 0, margin: 0 }, true) : { anchorName: "auto" };
}
function usePanelAnchorPosition(options) {
  if (PANEL_ANCHOR_BACKEND === "hook" && hostUseAnchoredPosition !== void 0) {
    return hostUseAnchoredPosition(options);
  }
  const capped = hostUseAnchoredMaxHeight ?? (() => ANCHORED_MAX_HEIGHT_CAP);
  const maxHeight = capped(
    options.panelRef,
    ANCHORED_MAX_HEIGHT_CAP,
    "dsh-later-panel",
    options.margin
  );
  if (PANEL_ANCHOR_BACKEND === "hook") return null;
  if (PANEL_ANCHOR_BACKEND === "css-anchor") {
    return {
      ...cssAnchorPositionStyle(
        { side: options.side ?? "bottom", gap: options.gap, margin: options.margin },
        false
      ),
      maxHeight
    };
  }
  warnMissingHook("useAnchoredPosition / useAnchoredMaxHeight");
  return null;
}
function usePanelOutsideDismiss(root, open, setOpen, portal) {
  if (hostUseDismissOnOutsidePointer === void 0) {
    warnMissingHook("useDismissOnOutsidePointer");
    return;
  }
  hostUseDismissOnOutsidePointer(root, open, setOpen, portal);
}
var PANEL_MEASURE_STYLE = {
  visibility: "hidden",
  left: 0,
  top: 0
};
function useEscapeToClose(open, setOpen) {
  const setOpenRef = (0, import_react.useRef)(setOpen);
  setOpenRef.current = setOpen;
  (0, import_react.useEffect)(() => {
    if (!open) return void 0;
    const onKey = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setOpenRef.current(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
}
var EmptyIcon = () => null;
function firstIcon(...candidates) {
  return candidates.find((candidate) => candidate !== void 0) ?? EmptyIcon;
}
var Tag = pick("Tag");
var IconClock = firstIcon(
  pick("IconClockOutlineRegular"),
  pick("IconClockOutline16")
);
var IconCopy = firstIcon(
  pick("IconCopyOutlineRegular"),
  pick("IconCopyOutline16")
);
var IconCheck = firstIcon(
  pick("IconCheckOutlineRegular"),
  pick("IconCheckOutline16")
);
var IconClose = firstIcon(
  pick("IconCloseOutlineRegular"),
  pick("IconCloseOutline16")
);
var IconChevronDown = firstIcon(
  pick("IconChevronDownOutlineRegular"),
  pick("IconChevronDownOutline14")
);
var IconChevronUp = firstIcon(
  pick("IconChevronUpOutlineRegular"),
  pick("IconChevronUpOutline14")
);
var IconEdit = firstIcon(
  pick("IconEditOutlineRegular"),
  pick("IconEditOutline16")
);
var IconPause = firstIcon(
  pick("IconPauseOutlineRegular"),
  pick("IconPauseOutline16")
);
var IconPlay = firstIcon(
  pick("IconPlayOutlineRegular"),
  pick("IconPlayOutline16")
);
var IconSend = firstIcon(
  pick("IconSendOutlineRegular"),
  pick("IconSendOutline16")
);
var IconTrash = firstIcon(
  pick("IconTrashOutlineRegular"),
  pick("IconTrashOutline16")
);
var IconInfo = firstIcon(
  pick("IconInfoOutlineRegular"),
  pick("IconQuestionOutline14")
);
var tooltipPortalProps = { portal: true };
var tooltipClippedProps = { onlyWhenClipped: true };
function FileTypeIconCompat({ path, size }) {
  const host = pick("FileTypeIcon");
  if (host !== void 0) return (0, import_react.createElement)(host, { path, size });
  const paperclip = pick("IconPaperclipOutline16");
  if (paperclip !== void 0) return (0, import_react.createElement)(paperclip, { size });
  return null;
}
function fileSizeTextCompat(bytes) {
  const host = pick("fileSizeText");
  if (host !== void 0) return host(bytes);
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Number.isInteger(kb) ? kb : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}
var hostInlineEditor = pick("InlineEditor");
function InlineEditorCompat(props) {
  if (hostInlineEditor !== void 0) return (0, import_react.createElement)(hostInlineEditor, props);
  return (0, import_react.createElement)(LocalInlineEditor, props);
}
function LocalInlineEditor({ value, label, onChange, onSave, onCancel, className }) {
  const ref = (0, import_react.useRef)(null);
  (0, import_react.useLayoutEffect)(() => {
    const node = ref.current;
    if (node === null) return;
    const fit = () => {
      node.style.height = "auto";
      node.style.height = `${node.scrollHeight + node.offsetHeight - node.clientHeight}px`;
    };
    fit();
    if (typeof ResizeObserver === "undefined") return void 0;
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [value]);
  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      onCancel();
      return;
    }
    const composing = event.nativeEvent.isComposing === true || event.nativeEvent.keyCode === 229;
    if (event.key !== "Enter" || event.shiftKey || composing) return;
    event.preventDefault();
    onSave();
  };
  return (0, import_react.createElement)("textarea", {
    ref,
    autoFocus: true,
    rows: 1,
    className,
    "aria-label": label,
    value,
    onChange: (event) => {
      onChange(event.currentTarget.value);
    },
    onKeyDown
  });
}

// src/client/group-status-facet.ts
var GROUP_STATUS_CLIENT = "dsh-group-status/client";
var FACET_ICON_SIZE = 14;
function groupStatusClient() {
  try {
    const mod = require(GROUP_STATUS_CLIENT);
    return typeof mod === "object" && mod !== null ? mod : void 0;
  } catch {
    return void 0;
  }
}
var NOOP_UNREGISTER = () => {
};
function registerLaterScheduleFacet(input) {
  const client = groupStatusClient();
  if (client === void 0 || typeof client.registerGroupStatusFacet !== "function") {
    return NOOP_UNREGISTER;
  }
  const peerProtocol = client.GROUP_STATUS_FACET_PROTOCOL_VERSION;
  if (peerProtocol !== LATER_SCHEDULE_FACET_PROTOCOL) {
    console.warn(
      `dsh-later: 跳过分组状态 facet 登记——对端协议版本 ${String(peerProtocol)} 与本插件实现的 v${LATER_SCHEDULE_FACET_PROTOCOL} 不一致`
    );
    return NOOP_UNREGISTER;
  }
  const facet = {
    protocol: LATER_SCHEDULE_FACET_PROTOCOL,
    id: LATER_SCHEDULE_FACET_ID,
    // 直接复用 store 的订阅面：本插件的 store 与 apply 同批创建，不存在「store 迟到」
    // 那条路径（对方代管时才需要包一层登记面订阅）。
    subscribe: (listener) => input.store.subscribe(listener),
    getSnapshot: () => input.store.getSnapshot(),
    fold: (snapshot, sessionIds) => foldLaterSchedule(snapshot, sessionIds),
    merge: mergeLaterSchedule,
    label: (fold) => laterScheduleFacetLabel(fold, input.scheduledWord()),
    // 图标自带配色（协议要求）：group-status 只管把元素放进徽标排格，不再反推颜色。
    renderIcon: (fold) => (0, import_react2.createElement)(
      "span",
      { style: { color: facetIconColor(fold.tone), display: "inline-flex", alignItems: "center" } },
      (0, import_react2.createElement)(IconClock, { size: FACET_ICON_SIZE })
    ),
    order: LATER_SCHEDULE_FACET_ORDER
  };
  const unregister = client.registerGroupStatusFacet(facet);
  return typeof unregister === "function" ? unregister : NOOP_UNREGISTER;
}
function mountLaterScheduleFacet(input) {
  let unregister;
  const detach = () => {
    const dispose = unregister;
    if (dispose === void 0) return;
    unregister = void 0;
    dispose();
  };
  return {
    refresh() {
      if (input.enabled()) {
        if (unregister === void 0) unregister = registerLaterScheduleFacet(input);
        return;
      }
      detach();
    },
    dispose: detach
  };
}

// src/client/components/SchedButton.tsx
var import_react9 = require("react");

// src/client/panel-focus.ts
function activeElementOf() {
  return typeof document === "undefined" ? null : document.activeElement;
}
function focusIntoPanel(panel) {
  try {
    panel.focus();
  } catch {
  }
}
function restoreFocusToTrigger(panel, trigger) {
  if (trigger === null) return false;
  const active = activeElementOf();
  const stillInside = active === null ? false : typeof panel.contains === "function" ? panel.contains(active) : active === panel;
  if (!stillInside) return false;
  try {
    trigger.focus();
    return true;
  } catch {
    return false;
  }
}

// src/time-utils.ts
function detectTimeZone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz?.length ? tz : "UTC";
  } catch {
    return "UTC";
  }
}
var INTL_LOCALE = {
  zh: "zh-CN",
  en: "en-US",
  ja: "ja-JP",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  ru: "ru-RU",
  pt: "pt-PT"
};
var REL_FALLBACK = {
  relOverdue: "已到期",
  relSoon: "即将发送",
  relMinutes: "约 {m} 分钟后",
  relHours: "约 {h} 小时后",
  relHoursMinutes: "约 {h} 小时 {m} 分后",
  relDays: "约 {d} 天后"
};
function formatRelative(epoch, now = Date.now(), phrases = REL_FALLBACK) {
  const diff = epoch - now;
  if (diff < 0) return phrases.relOverdue;
  if (diff < MINUTE_MS) return phrases.relSoon;
  const minutes = Math.round(diff / MINUTE_MS);
  if (minutes < 60) return phrases.relMinutes.replace("{m}", String(minutes));
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (hours < 24) {
    return restMinutes === 0 ? phrases.relHours.replace("{h}", String(hours)) : phrases.relHoursMinutes.replace("{h}", String(hours)).replace("{m}", String(restMinutes));
  }
  return phrases.relDays.replace("{d}", String(Math.floor(hours / 24)));
}
var MINUTE_MS = 60 * 1e3;
var FORMAT_CACHE = /* @__PURE__ */ new Map();
function formatterOf(kind, key, build) {
  const cacheKey = `${kind}|${key}`;
  const cached = FORMAT_CACHE.get(cacheKey);
  if (cached !== void 0) return cached;
  const formatter = build();
  FORMAT_CACHE.set(cacheKey, formatter);
  return formatter;
}
function formatAbsolute(epoch, timeZone, locale = "zh") {
  const intlLocale = INTL_LOCALE[locale] ?? "zh-CN";
  const formatter = formatterOf("abs", `${intlLocale}|${timeZone}`, () => new Intl.DateTimeFormat(intlLocale, {
    timeZone,
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }));
  return formatter.format(epoch).replace(/\s+/g, " ");
}
function formatHhmm(epoch, timeZone) {
  const formatter = formatterOf("hhmm", timeZone, () => new Intl.DateTimeFormat("en-GB-u-ca-iso8601-nu-latn", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }));
  return formatter.format(epoch);
}
var LOCAL_CLOCK = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,3}))?$/;
var LOCAL_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
function parseLocalClock(raw) {
  if (typeof raw !== "string") return void 0;
  const m = LOCAL_CLOCK.exec(raw.trim());
  if (m === null) return void 0;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  const second = m[3] === void 0 ? 0 : Number(m[3]);
  const millisecond = m[4] === void 0 ? 0 : Number(m[4].padEnd(3, "0"));
  if (hour > 23 || minute > 59 || second > 59) return void 0;
  return { hour, minute, second, millisecond };
}
function canonicalLocalClock(raw) {
  const parts = parseLocalClock(raw);
  if (parts === void 0) return void 0;
  const base = `${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`;
  return parts.millisecond === 0 && !hasMillisecond(raw) ? base : `${base}.${String(parts.millisecond).padStart(3, "0")}`;
}
function hasMillisecond(raw) {
  return typeof raw === "string" && /\.\d/.test(raw);
}
function parseLocalDate(raw) {
  if (typeof raw !== "string") return void 0;
  const m = LOCAL_DATE.exec(raw.trim());
  if (m === null) return void 0;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return void 0;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return void 0;
  return { year, month, day };
}
function pad2(value) {
  return value < 10 ? `0${value}` : String(value);
}

// src/client/useSchedT.ts
var import_react3 = require("react");
var noopSubscribe = () => () => {
};
function useSchedT(locale, seatT) {
  const subscribe = (0, import_react3.useCallback)(
    (onStoreChange) => locale === void 0 ? noopSubscribe() : locale.subscribe(onStoreChange),
    [locale]
  );
  const getActive = (0, import_react3.useCallback)(() => locale === void 0 ? "zh" : locale.getSnapshot().active, [locale]);
  const active = (0, import_react3.useSyncExternalStore)(subscribe, getActive);
  const lang = isLocaleId(active) ? active : "zh";
  const t = dictFor(active);
  return { lang, t, tr: schedTranslate(seatT, active) };
}
function schedTranslate(seatT, localeId) {
  const fallback = dictFor(localeId);
  if (seatT === void 0) {
    return (key, params) => params === void 0 ? fallback[key] : format(fallback[key], params);
  }
  return (key, params) => {
    const raw = params === void 0 ? seatT(key) : seatT(key, params);
    if (raw !== key) return raw;
    const template = fallback[key];
    return params === void 0 ? template : format(template, params);
  };
}

// src/client/components/SchedPanel.tsx
var import_react5 = require("react");
var import_react_dom = require("react-dom");

// src/smart-window.ts
var DEFAULT_SMART_WINDOW = Object.freeze({
  workStart: "09:00",
  workEnd: "18:00",
  lunchStart: "12:00",
  lunchEnd: "14:00",
  eveningEnd: "22:00"
});
var HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
function isValidHhmm(value) {
  return typeof value === "string" && HHMM_RE.test(value);
}
function pickSmartWindowFields(raw) {
  const pick2 = (key, fallback) => isValidHhmm(raw?.[key]) ? raw[key] : fallback;
  return {
    workStart: pick2("workStart", DEFAULT_SMART_WINDOW.workStart),
    workEnd: pick2("workEnd", DEFAULT_SMART_WINDOW.workEnd),
    lunchStart: pick2("lunchStart", DEFAULT_SMART_WINDOW.lunchStart),
    lunchEnd: pick2("lunchEnd", DEFAULT_SMART_WINDOW.lunchEnd),
    eveningEnd: pick2("eveningEnd", DEFAULT_SMART_WINDOW.eveningEnd)
  };
}
function sanitizeSmartWindowConfig(raw) {
  const picked = pickSmartWindowFields(raw);
  return isValidWindow(picked) ? picked : DEFAULT_SMART_WINDOW;
}
var SMART_MIN_DELAY_MS = 2 * 60 * 1e3;
var MINUTE_MS2 = 60 * 1e3;
var DAY_MS = 24 * 60 * 60 * 1e3;
function hhmmToMinutes(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (match === null) return void 0;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return void 0;
  return hour * 60 + minute;
}
var SMART_WINDOW_ORDER = Object.freeze([
  Object.freeze(["workStart", "lunchStart"]),
  Object.freeze(["lunchStart", "lunchEnd"]),
  Object.freeze(["lunchEnd", "workEnd"]),
  Object.freeze(["workEnd", "eveningEnd"])
]);
function firstOrderViolation(window2) {
  for (const [left, right] of SMART_WINDOW_ORDER) {
    const a = hhmmToMinutes(window2[left]);
    const b = hhmmToMinutes(window2[right]);
    if (a === void 0 || b === void 0 || a >= b) return [left, right];
  }
  return null;
}
function isValidWindow(window2) {
  return firstOrderViolation(window2) === null;
}
var FORMATTER_CACHE = /* @__PURE__ */ new Map();
function formatterFor(timeZone) {
  const cached = FORMATTER_CACHE.get(timeZone);
  if (cached !== void 0) return cached;
  const formatter = new Intl.DateTimeFormat("en-US-u-ca-iso8601-nu-latn", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  FORMATTER_CACHE.set(timeZone, formatter);
  return formatter;
}
function localDateOf(epoch, timeZone) {
  const f = localFieldsOf(epoch, timeZone);
  return `${String(f.year).padStart(4, "0")}-${String(f.month).padStart(2, "0")}-${String(f.day).padStart(2, "0")}`;
}
function addLocalDays(date, days) {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(
    Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days)
  );
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}
function localFieldsOf(epoch, timeZone) {
  const formatter = formatterFor(timeZone);
  const parts = Object.fromEntries(
    formatter.formatToParts(epoch).map((part) => [part.type, part.value])
  );
  return {
    year: Number(parts["year"]),
    month: Number(parts["month"]),
    day: Number(parts["day"]),
    hour: Number(parts["hour"]),
    minute: Number(parts["minute"]),
    second: Number(parts["second"])
  };
}
function offsetOf(epoch, timeZone) {
  const f = localFieldsOf(epoch, timeZone);
  return Date.UTC(f.year, f.month - 1, f.day, f.hour, f.minute, f.second, 0) - epoch;
}
function resolveWallClock(epochOnDay, timeZone, hour, minute, second = 0) {
  const base = localFieldsOf(epochOnDay, timeZone);
  const localEpoch = Date.UTC(base.year, base.month - 1, base.day, hour, minute, second, 0);
  const offsets = /* @__PURE__ */ new Set();
  for (let delta = -2; delta <= 2; delta += 1) {
    offsets.add(offsetOf(localEpoch + delta * DAY_MS, timeZone));
  }
  const candidates = [];
  for (const offset of offsets) {
    const candidate = localEpoch - offset;
    const f = localFieldsOf(candidate, timeZone);
    if (f.year === base.year && f.month === base.month && f.day === base.day && f.hour === hour && f.minute === minute && f.second === second) {
      candidates.push(candidate);
    }
  }
  candidates.sort((a, b) => a - b);
  return candidates[0];
}
function nextMinutesAfter(now, timeZone, minutes) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  let probe = resolveWallClock(now, timeZone, hour, minute);
  if (probe === void 0) {
    probe = resolveWallClock(now + DAY_MS, timeZone, hour, minute);
  }
  if (probe === void 0) {
    return Date.UTC(
      localFieldsOf(now, timeZone).year,
      localFieldsOf(now, timeZone).month - 1,
      localFieldsOf(now, timeZone).day,
      hour,
      minute,
      0,
      0
    );
  }
  if (probe > now) return probe;
  const nextDay = resolveWallClock(probe + DAY_MS, timeZone, hour, minute) ?? probe + DAY_MS;
  return nextDay > now ? nextDay : nextDay + DAY_MS;
}
function nextSmartTarget(now, timeZone, window2 = DEFAULT_SMART_WINDOW) {
  if (!isValidWindow(window2)) throw new TypeError("smart window configuration is invalid");
  const fields = localFieldsOf(now, timeZone);
  const minutes = fields.hour * 60 + fields.minute;
  const lunchStart = hhmmToMinutes(window2.lunchStart);
  const lunchEnd = hhmmToMinutes(window2.lunchEnd);
  if (minutes >= lunchStart && minutes < lunchEnd) {
    return now + SMART_MIN_DELAY_MS;
  }
  const workStart = hhmmToMinutes(window2.workStart);
  const eveningStart = hhmmToMinutes(window2.workEnd);
  const candidates = [
    nextMinutesAfter(now, timeZone, workStart),
    nextMinutesAfter(now, timeZone, lunchEnd),
    nextMinutesAfter(now, timeZone, eveningStart)
  ].filter((target) => target > now + SMART_MIN_DELAY_MS);
  if (candidates.length === 0) {
    const earliest = Math.min(
      nextMinutesAfter(now, timeZone, workStart),
      nextMinutesAfter(now, timeZone, lunchEnd),
      nextMinutesAfter(now, timeZone, eveningStart)
    );
    return Math.max(earliest, now + SMART_MIN_DELAY_MS);
  }
  return Math.min(...candidates);
}
function epochFromLocal(date, time, timeZone) {
  const day = parseLocalDate(date);
  const clock = parseLocalClock(time);
  if (day === void 0 || clock === void 0) return void 0;
  const { year, month } = day;
  const { hour, minute, second } = clock;
  const localEpochSecond = Date.UTC(year, month - 1, day.day, hour, minute, second, 0);
  const offsets = /* @__PURE__ */ new Set();
  for (let delta = -2; delta <= 2; delta += 1) {
    offsets.add(offsetOf(localEpochSecond + delta * DAY_MS, timeZone));
  }
  const candidates = [];
  for (const offset of offsets) {
    const candidate = localEpochSecond - offset + clock.millisecond;
    const f = localFieldsOf(candidate, timeZone);
    if (f.year === year && f.month === month && f.day === day.day && f.hour === hour && f.minute === minute && f.second === second) {
      candidates.push(candidate);
    }
  }
  candidates.sort((a, b) => a - b);
  return candidates[0];
}
function nextSmartAt(now, timeZone, window2 = DEFAULT_SMART_WINDOW) {
  let target;
  try {
    target = nextSmartTarget(now, timeZone, window2);
  } catch {
    return null;
  }
  let parts;
  try {
    parts = localFieldsOf(target, timeZone);
  } catch {
    return null;
  }
  const date = `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
  const time = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}:${String(parts.second).padStart(2, "0")}`;
  return {
    date,
    time,
    time_zone: timeZone,
    epoch: target
  };
}

// src/client/rel-phrases.ts
function relPhrases(t) {
  return {
    relOverdue: t.relPhraseOverdue,
    relSoon: t.relPhraseSoon,
    relMinutes: t.relPhraseMinutes,
    relHours: t.relPhraseHours,
    relHoursMinutes: t.relPhraseHoursMinutes,
    relDays: t.relPhraseDays
  };
}

// src/client/components/TaskList.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function scheduleStateOf(item, now) {
  return Date.parse(item.scheduled_at) <= now ? "overdue" : "scheduled";
}
function TaskList({ items, now, deliveredIds, cancellingIds, onDelete, timeZone, t, lang }) {
  if (items.length === 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "ss-empty", "data-ss-empty": "", children: t.emptyTasks });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "ss-tasks", "data-ss-tasks": "", children: items.map((item) => {
    const dotState = deliveredIds?.has(item.id) ? "delivered" : cancellingIds?.has(item.id) ? "cancelled" : scheduleStateOf(item, now);
    const isCancelled = dotState === "cancelled";
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: isCancelled ? "ss-task cancelled" : "ss-task", "data-ss-task": item.id, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `ss-dot ${dotState}`, "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "ss-task-main", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "ss-task-time", children: [
          formatAbsolute(Date.parse(item.scheduled_at), timeZone, lang),
          " · ",
          formatRelative(Date.parse(item.scheduled_at), now, relPhrases(t))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "ss-task-prompt", children: item.prompt })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: "ss-task-del",
          title: t.deleteTask,
          "aria-label": `${t.deleteTask}: ${item.prompt}`,
          onClick: (event) => {
            event.stopPropagation();
            onDelete(item.id);
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconClose, { size: 14 })
        }
      )
    ] }, item.id);
  }) });
}

// src/client/strings.ts
var CLIENT_ERR = {
  NO_SESSION: "SS_ERR_NO_SESSION",
  NOT_ACCEPTED: "SS_ERR_NOT_ACCEPTED"
};

// src/client/useCountdown.ts
var import_react4 = require("react");
function useNow(intervalMs = 1e3) {
  const [now, setNow] = (0, import_react4.useState)(() => Date.now());
  const prevMsRef = (0, import_react4.useRef)(intervalMs);
  (0, import_react4.useEffect)(() => {
    const resuming = prevMsRef.current <= 0;
    prevMsRef.current = intervalMs;
    if (!(intervalMs > 0)) return void 0;
    if (resuming) setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

// src/client/components/SchedPanel.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function atOnDay(dayOffset, hhmm, timeZone, now) {
  const time = canonicalLocalClock(hhmm);
  if (time === void 0) return null;
  const date = addLocalDays(localDateOf(now, timeZone), dayOffset);
  const epoch = epochFromLocal(date, time, timeZone);
  if (epoch === void 0 || Number.isNaN(epoch)) return null;
  return { at: { date, time, time_zone: timeZone }, epoch };
}
function SchedPanel({
  defaultPrompt,
  schedules,
  timeZone,
  busy,
  t,
  lang,
  onClose,
  onCreate,
  onDelete,
  bottom,
  anchorRef,
  panelRef: externalPanelRef,
  smartWindow = DEFAULT_SMART_WINDOW,
  promptLimits
}) {
  const now = useNow(1e3);
  const localPanelRef = (0, import_react5.useRef)(null);
  const panelRef = externalPanelRef ?? localPanelRef;
  const anchored = usePanelAnchorPosition({
    open: true,
    anchorRef: anchorRef ?? { current: null },
    panelRef,
    side: "top",
    align: "start",
    gap: 4,
    margin: 12
  });
  const panelStyle = PANEL_ANCHOR_BACKEND === "static" ? { bottom } : anchored ?? PANEL_MEASURE_STYLE;
  const [selected, setSelected] = (0, import_react5.useState)("after-600");
  const [customDate, setCustomDate] = (0, import_react5.useState)(() => {
    const f = localFieldsOf(Date.now(), timeZone);
    return `${String(f.year).padStart(4, "0")}-${String(f.month).padStart(2, "0")}-${String(f.day).padStart(2, "0")}`;
  });
  const [customTime, setCustomTime] = (0, import_react5.useState)("18:00");
  const [error, setError] = (0, import_react5.useState)(null);
  const [cancelling, setCancelling] = (0, import_react5.useState)(/* @__PURE__ */ new Set());
  const [delivered, setDelivered] = (0, import_react5.useState)(/* @__PURE__ */ new Set());
  const deliveredTimers = (0, import_react5.useRef)([]);
  const prevIds = (0, import_react5.useRef)(null);
  (0, import_react5.useEffect)(() => {
    const currentIds = new Set(schedules.map((item) => item.id));
    const previous = prevIds.current;
    prevIds.current = currentIds;
    if (previous === null) return;
    const gone = [...previous].filter((id) => !currentIds.has(id) && !cancelling.has(id));
    if (gone.length === 0) return;
    setDelivered((existing) => /* @__PURE__ */ new Set([...existing, ...gone]));
    for (const id of gone) {
      const timer = window.setTimeout(() => {
        setDelivered((existing) => {
          const next = new Set(existing);
          next.delete(id);
          return next;
        });
      }, 3e3);
      deliveredTimers.current.push(timer);
    }
  }, [schedules, cancelling]);
  (0, import_react5.useEffect)(
    () => () => {
      for (const timer of deliveredTimers.current) window.clearTimeout(timer);
    },
    []
  );
  const quickOptions = (0, import_react5.useMemo)(() => {
    const options = [
      { kind: "after", seconds: 600, label: t.quick10m },
      { kind: "after", seconds: 3600, label: t.quick1h }
    ];
    const todayEvening = atOnDay(0, smartWindow.workEnd, timeZone, now);
    if (todayEvening !== null && todayEvening.epoch > now) {
      options.push({ kind: "at", ...todayEvening, label: `${t.today} ${smartWindow.workEnd}` });
    }
    const tomorrowMorning = atOnDay(1, smartWindow.workStart, timeZone, now);
    if (tomorrowMorning !== null && tomorrowMorning.epoch > now) {
      options.push({ kind: "at", ...tomorrowMorning, label: `${t.tomorrow} ${smartWindow.workStart}` });
    }
    const smart = nextSmartAt(now, timeZone, smartWindow);
    if (smart !== null) {
      options.push({
        kind: "smart",
        at: { date: smart.date, time: smart.time, time_zone: smart.time_zone },
        epoch: smart.epoch,
        label: t.quickSmart
      });
    }
    options.push({ kind: "custom", label: t.quickCustom });
    return options;
  }, [timeZone, now, t, smartWindow]);
  const target = (0, import_react5.useMemo)(() => {
    if (selected === "custom") {
      const time = canonicalLocalClock(customTime);
      if (time === void 0) return null;
      const epoch = epochFromLocal(customDate, time, timeZone);
      if (epoch === void 0 || Number.isNaN(epoch) || epoch <= now) return null;
      return { at: { date: customDate, time, time_zone: timeZone }, epoch };
    }
    const option = quickOptions.find((item) => keyOf(item) === selected);
    if (option === void 0 || option.kind === "custom") return null;
    if (option.kind === "after") return { after_seconds: option.seconds, epoch: now + option.seconds * 1e3 };
    return { at: option.at, epoch: option.epoch };
  }, [selected, customDate, customTime, timeZone, now, quickOptions]);
  const targetLabel = (0, import_react5.useMemo)(() => {
    if (target === void 0 || target === null) return null;
    return `${formatAbsolute(target.epoch, timeZone, lang)} · ${formatRelative(target.epoch, now, relPhrases(t))}`;
  }, [target, timeZone, now, lang, t]);
  const handleConfirm = async () => {
    const text = defaultPrompt.trim();
    if (text.length === 0) {
      setError(t.errPromptEmpty);
      return;
    }
    const maxChars = promptLimits?.maxChars ?? 1e3;
    if (text.length > maxChars) {
      setError(format(t.errPromptTooLong, { maxChars }));
      return;
    }
    if (target === null) {
      setError(t.errTimePast);
      return;
    }
    setError(null);
    try {
      await onCreate(
        target.at !== void 0 ? { prompt: text, at: target.at } : { prompt: text, after_seconds: target.after_seconds }
      );
      onClose();
    } catch (cause) {
      const raw = cause instanceof Error ? cause.message : String(cause);
      const message = raw === CLIENT_ERR.NO_SESSION ? t.errNoSession : raw === CLIENT_ERR.NOT_ACCEPTED ? t.errNotAcceptedStashed : raw;
      setError(format(t.errCreateFailed, { message }));
    }
  };
  const handleDelete = (id) => {
    setCancelling((current) => new Set(current).add(id));
    try {
      onDelete(id);
    } catch (cause) {
      setError(format(t.errDeleteFailed, { message: cause instanceof Error ? cause.message : String(cause) }));
    }
    window.setTimeout(() => {
      setCancelling((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }, 2500);
  };
  const promptEmpty = defaultPrompt.trim().length === 0;
  const canConfirm = !busy && !promptEmpty && target !== null;
  const panel = /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "div",
    {
      ref: panelRef,
      className: "ss-panel",
      "data-ss-panel": "",
      role: "dialog",
      "aria-label": t.panelTitle,
      tabIndex: -1,
      style: panelStyle,
      onClick: (event) => event.stopPropagation(),
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "ss-panel-header", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "ss-panel-title", children: t.panelTitle }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "ss-panel-close", "aria-label": t.close, onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconClose, { size: 14 }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ss-quick-grid", role: "group", "aria-label": t.quickGroupLabel, children: quickOptions.map((option) => {
          const key = keyOf(option);
          const active = selected === key || option.kind === "custom" && selected === "custom";
          return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              "aria-pressed": active,
              className: active ? "ss-quick-chip ss-active" : "ss-quick-chip",
              onClick: () => {
                setSelected(key);
                setError(null);
              },
              children: option.label
            },
            key
          );
        }) }),
        selected === "custom" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "ss-custom-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "date",
              className: "ss-input",
              "aria-label": t.dateLabel,
              value: customDate,
              onChange: (event) => {
                if (event.target.value) setCustomDate(event.target.value);
              }
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "time",
              className: "ss-input",
              "aria-label": t.timeLabel,
              value: customTime,
              onChange: (event) => {
                if (event.target.value) setCustomTime(event.target.value);
              }
            }
          )
        ] }),
        target !== null && targetLabel !== null && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ss-hint", style: { margin: "6px 0 0" }, children: targetLabel }),
        error !== null && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ss-error", role: "alert", style: { marginTop: 6 }, children: error }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ss-tasklist-head", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "ss-hint", children: [
          t.taskListTitle,
          schedules.length > 0 ? ` (${schedules.length})` : ""
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          TaskList,
          {
            items: schedules,
            now,
            deliveredIds: delivered,
            cancellingIds: cancelling,
            onDelete: handleDelete,
            timeZone,
            t,
            lang
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ss-footer", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "ss-confirm",
            disabled: !canConfirm,
            onClick: () => void handleConfirm(),
            children: busy ? t.sending : target !== null ? format(t.confirmAdd, { time: formatAbsolute(target.epoch, timeZone, lang) }) : t.confirmAddNoTime
          }
        ) }),
        promptEmpty && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "ss-hint", style: { marginTop: 6 }, children: t.promptFromDraft })
      ]
    }
  );
  if (typeof document === "undefined") return panel;
  return (0, import_react_dom.createPortal)(panel, document.body);
}
function keyOf(option) {
  switch (option.kind) {
    case "after":
      return `after-${option.seconds}`;
    case "at":
      return `at-${option.at.date}-${option.at.time}`;
    case "smart":
      return "smart";
    case "custom":
      return "custom";
  }
}

// src/client/hooks/useSchedules.ts
var import_react7 = require("react");

// src/client/local-store.ts
var STORAGE_KEY = "dsh-later:pending";
function readPending() {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isPendingSchedule);
  } catch {
    return [];
  }
}
function writePending(pending) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
  } catch {
  }
}
function appendPending(payload) {
  const pending = readPending();
  const clientSeq = pending.reduce((max, item2) => Math.max(max, item2.clientSeq), 0) + 1;
  const item = { clientSeq, createdAt: Date.now(), payload };
  writePending([...pending, item]);
  return item;
}
function removePending(clientSeq) {
  const pending = readPending().filter((item) => item.clientSeq !== clientSeq);
  writePending(pending);
}
function isPendingSchedule(value) {
  if (typeof value !== "object" || value === null) return false;
  const v = value;
  return typeof v["clientSeq"] === "number" && typeof v["createdAt"] === "number" && typeof v["payload"] === "object" && v["payload"] !== null;
}

// src/client/hooks/useStableHook.ts
var import_react6 = require("react");
function useStableHook(hook) {
  const frozen = (0, import_react6.useRef)(hook);
  return frozen.current;
}

// src/client/hooks/useSchedules.ts
function schedulesOf(projection) {
  return projection?.schedules ?? [];
}
var createLine = (input) => {
  const body = { prompt: input.prompt, time_zone: detectTimeZone() };
  if (input.at !== void 0) body["at"] = input.at;
  if (input.after_seconds !== void 0) body["after_seconds"] = input.after_seconds;
  return `/user-schedule-create ${JSON.stringify(body)}`;
};
var deleteLine = (id) => `/user-schedule-delete ${JSON.stringify({ id })}`;
var PENDING_SYNC_TOLERANCE_MS = 1e4;
function expectedAtInstant(at) {
  const epoch = epochFromLocal(at.date, at.time, at.time_zone);
  if (epoch === void 0 || Number.isNaN(epoch)) return void 0;
  return new Date(epoch).toISOString();
}
function pendingMatchesSchedule(pending, schedule) {
  if (pending.payload.prompt.trim() !== schedule.prompt.trim()) return false;
  const at = pending.payload.at;
  if (at !== void 0) return schedule.scheduled_at === expectedAtInstant(at);
  const afterSeconds = pending.payload.after_seconds;
  if (afterSeconds === void 0) return false;
  if (schedule.after_seconds !== afterSeconds) return false;
  const projectedAt = Date.parse(schedule.scheduled_at);
  if (Number.isNaN(projectedAt)) return false;
  return projectedAt >= pending.createdAt + afterSeconds * 1e3 - PENDING_SYNC_TOLERANCE_MS;
}
function remainingPendingAfterSync(pending, schedules) {
  const claimed = schedules.map(() => false);
  const remaining = [];
  for (const item of pending) {
    let matched = -1;
    for (let index = 0; index < schedules.length; index += 1) {
      if (claimed[index] === true) continue;
      if (pendingMatchesSchedule(item, schedules[index])) {
        matched = index;
        break;
      }
    }
    if (matched >= 0) claimed[matched] = true;
    else remaining.push(item);
  }
  return remaining;
}
var SELECT_DRAFT = (state) => state.draft;
function draftOf(value) {
  return typeof value === "string" ? value : "";
}
function useSchedules(inject2) {
  const { callCommand, sessionId, inputActions, input, useProjection, useInput } = inject2;
  const stableInputHook = useStableHook(useInput);
  const stableProjectionHook = useStableHook(useProjection);
  const [busy, setBusy] = (0, import_react7.useState)(false);
  const [anchorBottom, setAnchorBottom] = (0, import_react7.useState)(80);
  const rowRef = (0, import_react7.useRef)(null);
  const hookDraft = stableInputHook === void 0 ? "" : draftOf(stableInputHook(SELECT_DRAFT));
  const draft = input?.draft ?? hookDraft;
  const projection = stableProjectionHook === void 0 ? void 0 : stableProjectionHook("userSchedules");
  const schedules = (0, import_react7.useMemo)(() => schedulesOf(projection), [projection]);
  const nextEpoch = (0, import_react7.useMemo)(() => {
    return schedules.map((item) => Date.parse(item.scheduled_at)).filter((value) => !Number.isNaN(value)).sort((a, b) => a - b)[0];
  }, [schedules]);
  const enabled = draft.trim().length > 0 || schedules.length > 0;
  const reposition = (0, import_react7.useCallback)(() => {
    const el = rowRef.current;
    if (el === null) return;
    const rect = el.getBoundingClientRect();
    setAnchorBottom(Math.max(12, window.innerHeight - rect.top + 10));
  }, []);
  const [initialPending] = (0, import_react7.useState)(() => readPending());
  const pendingRef = (0, import_react7.useRef)(initialPending);
  const inFlightRef = (0, import_react7.useRef)(/* @__PURE__ */ new Set());
  const [pendingTick, setPendingTick] = (0, import_react7.useState)(0);
  const bumpPending = (0, import_react7.useCallback)(() => {
    setPendingTick((value) => value + 1);
  }, []);
  const consumePending = (0, import_react7.useCallback)(
    (clientSeq) => {
      removePending(clientSeq);
      pendingRef.current = pendingRef.current.filter((item) => item.clientSeq !== clientSeq);
      const nextInFlight = new Set(inFlightRef.current);
      nextInFlight.delete(clientSeq);
      inFlightRef.current = nextInFlight;
      bumpPending();
    },
    [bumpPending]
  );
  (0, import_react7.useEffect)(() => {
    const pending = pendingRef.current;
    if (pending.length === 0) return;
    const remaining = remainingPendingAfterSync(pending, schedules);
    if (remaining.length === pending.length) return;
    pendingRef.current = remaining;
    writePending(remaining);
    bumpPending();
  }, [schedules, bumpPending]);
  (0, import_react7.useEffect)(() => {
    const onOnline = () => bumpPending();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [bumpPending]);
  (0, import_react7.useEffect)(() => {
    if (!sessionId) return;
    const flush = async () => {
      const seqs = pendingRef.current.map((item) => item.clientSeq);
      for (const seq of seqs) {
        if (inFlightRef.current.has(seq)) continue;
        const item = pendingRef.current.find((entry) => entry.clientSeq === seq);
        if (item === void 0) continue;
        inFlightRef.current = new Set(inFlightRef.current).add(seq);
        let accepted = false;
        try {
          accepted = (await callCommand(sessionId, createLine(item.payload))).matched;
        } catch {
          accepted = false;
        }
        if (accepted) {
          consumePending(seq);
          continue;
        }
        const nextInFlight = new Set(inFlightRef.current);
        nextInFlight.delete(seq);
        inFlightRef.current = nextInFlight;
        return;
      }
    };
    void flush();
  }, [pendingTick, sessionId, callCommand, consumePending]);
  const handleCreate = (0, import_react7.useCallback)(async (inputPayload) => {
    if (!sessionId) {
      throw new Error(CLIENT_ERR.NO_SESSION);
    }
    setBusy(true);
    try {
      const accepted = await callCommand(sessionId, createLine(inputPayload));
      if (!accepted.matched) {
        const item = appendPending(inputPayload);
        pendingRef.current = [...pendingRef.current, item];
        bumpPending();
        throw new Error(CLIENT_ERR.NOT_ACCEPTED);
      }
    } finally {
      setBusy(false);
    }
  }, [sessionId, callCommand, bumpPending]);
  const handleDelete = (0, import_react7.useCallback)(async (id) => {
    if (!sessionId) return;
    await callCommand(sessionId, deleteLine(id));
  }, [sessionId, callCommand]);
  const handleCancelAll = (0, import_react7.useCallback)(async () => {
    if (!sessionId) return;
    await Promise.all(schedules.map((item) => callCommand(sessionId, deleteLine(item.id))));
  }, [sessionId, schedules, callCommand]);
  const handleClearDraft = (0, import_react7.useCallback)(() => {
    inputActions?.setDraft("");
  }, [inputActions]);
  return {
    draft,
    schedules,
    nextEpoch,
    enabled,
    busy,
    anchorBottom,
    reposition,
    handleCreate,
    handleDelete,
    handleCancelAll,
    handleClearDraft,
    rowRef
  };
}

// src/client/hooks/useSchedulerSettings.ts
var import_react8 = require("react");

// src/client/bubble-marker.ts
function resolveBubbleMarker(snapshot) {
  if (snapshot.status !== "ready") return "left";
  const value = snapshot.value;
  if (value === null || typeof value !== "object") return "left";
  const raw = value["bubbleMarker"];
  return raw === "off" || raw === "meta" || raw === "hover" ? raw : "left";
}
function planBubbleMarker(input) {
  if (input.style === "off") return "off";
  if (!input.nodeReady || !input.contentReady) return "wait";
  if (input.nodeSlotKind !== void 0 && input.nodeSlotKind !== "keyed") return "wait";
  if (input.registered) return "wait";
  return "register";
}

// src/client/button-placement.ts
var DEFAULT_BUTTON_PLACEMENT = "right";
var BUTTON_PLACEMENT_SLOTS = {
  left: "conversation.input.left",
  right: "conversation.input.right"
};
function resolveButtonPlacement(snapshot) {
  if (snapshot.status !== "ready") return DEFAULT_BUTTON_PLACEMENT;
  const value = snapshot.value;
  if (value === null || typeof value !== "object") return DEFAULT_BUTTON_PLACEMENT;
  const raw = value["buttonPlacement"];
  return raw === "left" ? "left" : DEFAULT_BUTTON_PLACEMENT;
}

// src/client/bar-style.ts
var DEFAULT_PROGRESS_BAR_STYLE = "official";
function resolveProgressBarStyle(snapshot) {
  if (snapshot.status !== "ready") return DEFAULT_PROGRESS_BAR_STYLE;
  const value = snapshot.value;
  if (value === null || typeof value !== "object") return DEFAULT_PROGRESS_BAR_STYLE;
  const raw = value["progressBarStyle"];
  return raw === "classic" ? "classic" : DEFAULT_PROGRESS_BAR_STYLE;
}

// src/client/hooks/useSchedulerSettings.ts
var CLIENT_DEFAULT_MAX_PROMPT_CHARS = 1e3;
var FALLBACK_PROMPT = {
  allowLong: false,
  maxChars: CLIENT_DEFAULT_MAX_PROMPT_CHARS
};
var FALLBACK = {
  ready: false,
  showButton: true,
  buttonPlacement: DEFAULT_BUTTON_PLACEMENT,
  bubbleMarker: "left",
  progressBarStyle: DEFAULT_PROGRESS_BAR_STYLE,
  smartWindow: sanitizeSmartWindowConfig(void 0),
  promptLimits: FALLBACK_PROMPT
};
function resolvePromptLimitsFromSnapshot(snap) {
  if (snap.status !== "ready") return FALLBACK_PROMPT;
  const value = snap.value ?? {};
  const allowLong = value["allowLongPrompts"] === true;
  const raw = value["maxPromptChars"];
  const valid = typeof raw === "number" && Number.isFinite(raw) && raw >= 1 && Math.floor(raw) === raw;
  if (allowLong && valid) return { allowLong: true, maxChars: raw };
  return FALLBACK_PROMPT;
}
function resolveFromSnapshot(snap) {
  if (snap.status !== "ready") {
    return {
      ready: false,
      showButton: true,
      buttonPlacement: DEFAULT_BUTTON_PLACEMENT,
      bubbleMarker: "left",
      progressBarStyle: DEFAULT_PROGRESS_BAR_STYLE,
      smartWindow: FALLBACK.smartWindow,
      promptLimits: FALLBACK_PROMPT
    };
  }
  const value = snap.value ?? {};
  return {
    ready: true,
    // 仅显式 false 隐藏；缺失/非法一律回退显示（与 schema 默认 true 同源）。
    showButton: value["showButton"] !== false,
    buttonPlacement: resolveButtonPlacement(snap),
    bubbleMarker: resolveBubbleMarker(snap),
    progressBarStyle: resolveProgressBarStyle(snap),
    smartWindow: sanitizeSmartWindowConfig(
      value
    ),
    promptLimits: resolvePromptLimitsFromSnapshot(snap)
  };
}
var NOOP_SUBSCRIBE = () => () => void 0;
var EMPTY_SNAPSHOT = { status: "unavailable" };
function useSchedulerSettings(scope) {
  const getSnapshot = (0, import_react8.useCallback)(
    () => scope === void 0 ? EMPTY_SNAPSHOT : scope.getSnapshot(),
    [scope]
  );
  const subscribe = (0, import_react8.useCallback)(
    (onStoreChange) => scope === void 0 ? NOOP_SUBSCRIBE() : scope.subscribe(onStoreChange),
    [scope]
  );
  const raw = (0, import_react8.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
  return (0, import_react8.useMemo)(() => resolveFromSnapshot(raw), [raw]);
}

// src/client/components/SchedButton.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function SchedButton(props) {
  const { callCommand, sessionId, inputActions, input, useProjection, useInput, locale, schedulerScope } = props;
  const { lang, t } = useSchedT(locale);
  const { smartWindow, promptLimits, showButton } = useSchedulerSettings(schedulerScope);
  const [open, setOpen] = (0, import_react9.useState)(false);
  const {
    draft,
    schedules,
    enabled,
    busy,
    anchorBottom,
    reposition,
    handleCreate,
    handleDelete,
    rowRef
  } = useSchedules({
    callCommand,
    sessionId,
    inputActions,
    input,
    useProjection,
    useInput
  });
  useEscapeToClose(open, setOpen);
  (0, import_react9.useEffect)(() => {
    if (!open) return void 0;
    reposition();
    window.addEventListener("resize", reposition);
    return () => window.removeEventListener("resize", reposition);
  }, [open, reposition]);
  const panelRef = (0, import_react9.useRef)(null);
  usePanelOutsideDismiss(rowRef, open, setOpen, panelRef);
  const btnRef = (0, import_react9.useRef)(null);
  (0, import_react9.useEffect)(() => {
    if (!open) return void 0;
    const panel = panelRef.current;
    if (panel !== null) focusIntoPanel(panel);
    return void 0;
  }, [open]);
  const closePanel = () => {
    const panel = panelRef.current;
    if (panel !== null) restoreFocusToTrigger(panel, btnRef.current);
    setOpen(false);
  };
  const anchorTriggerStyle = usePanelAnchorTriggerStyle();
  if (!showButton) return null;
  const handleCreateWithErrorBoundary = async (inputPayload) => {
    try {
      await handleCreate(inputPayload);
    } catch {
      setOpen(false);
      throw new Error(t.editErrNotAccepted);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { ref: rowRef, className: "ss-sched-row", "data-ss-sched-row": "", style: anchorTriggerStyle, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "button",
      {
        type: "button",
        className: open ? "ss-sched-btn ss-active" : "ss-sched-btn",
        title: t.buttonSchedule,
        "aria-label": t.buttonSchedule,
        "aria-expanded": open,
        disabled: !enabled,
        onClick: () => setOpen((value) => !value),
        ref: btnRef,
        children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(IconClock, { size: 16 })
      }
    ),
    open && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
      !hasOfficialOutsideDismiss && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "ss-backdrop", onClick: closePanel, "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        SchedPanel,
        {
          defaultPrompt: draft,
          schedules,
          timeZone: detectTimeZone(),
          busy,
          t,
          lang,
          onClose: closePanel,
          onCreate: handleCreateWithErrorBoundary,
          onDelete: (id) => void handleDelete(id),
          bottom: anchorBottom,
          anchorRef: rowRef,
          panelRef,
          smartWindow,
          promptLimits
        }
      )
    ] })
  ] });
}

// src/client/components/ScheduleDock.tsx
var import_react10 = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/attachment-failure.ts
function classifyAttachmentFailure(error) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /session\/attachment-invalid|not referenced by this session/i.test(message) ? "pending-send" : "unavailable";
}

// src/client/dock-stack.ts
var DOCK_SLOT_NAME = "conversation.input.dock";
function visibleRootOf(entry, probe) {
  if (entry.getAttribute("data-slot-error") !== null) return null;
  const display = probe.display(entry);
  if (display === "none") return null;
  if (display !== "contents") {
    return probe.visible(entry) ? entry : null;
  }
  for (let child = entry.firstElementChild; child !== null; child = child.nextElementSibling) {
    const hit = visibleRootOf(child, probe);
    if (hit !== null) return hit;
  }
  return null;
}
function slotAnchorOf(node) {
  let current = node.parentElement;
  while (current !== null) {
    if (current.getAttribute("data-slot") === DOCK_SLOT_NAME) return current;
    current = current.parentElement;
  }
  return null;
}
function entryOf(node, anchor) {
  let current = node;
  while (current !== null && current.parentElement !== anchor) {
    current = current.parentElement;
  }
  return current;
}
function evaluateDockStack(node, probe) {
  const anchor = slotAnchorOf(node);
  if (anchor === null) return { attachesAbove: false, hasBelow: false };
  const entry = entryOf(node, anchor);
  if (entry === null) return { attachesAbove: false, hasBelow: false };
  let attachesAbove = false;
  let previous = entry.previousElementSibling;
  while (previous !== null) {
    const root = visibleRootOf(previous, probe);
    if (root !== null) {
      const marginBottom = probe.marginBottom(root);
      attachesAbove = Number.isFinite(marginBottom) && marginBottom < 0;
      break;
    }
    previous = previous.previousElementSibling;
  }
  let hasBelow = false;
  let next = entry.nextElementSibling;
  while (next !== null) {
    if (visibleRootOf(next, probe) !== null) {
      hasBelow = true;
      break;
    }
    next = next.nextElementSibling;
  }
  return { attachesAbove, hasBelow };
}

// src/client/bar-geometry.ts
var BAR_UNIT_MS = 36e5;
function barWindow(item, end, now, firstSeen) {
  let start;
  if (item.kind === "after") {
    const windowSec = item.window_seconds ?? item.after_seconds;
    if (windowSec !== void 0) {
      start = end - windowSec * 1e3;
    } else if (item.created_at !== void 0) {
      const parsed = Date.parse(item.created_at);
      start = Number.isNaN(parsed) ? firstSeen.get(item.id) ?? now : parsed;
    } else {
      start = firstSeen.get(item.id) ?? now;
    }
  } else if (item.kind === "every" && item.every_seconds !== void 0) {
    start = end - item.every_seconds * 1e3;
  } else if (item.created_at !== void 0) {
    const parsed = Date.parse(item.created_at);
    start = Number.isNaN(parsed) ? firstSeen.get(item.id) ?? now : parsed;
  } else {
    start = firstSeen.get(item.id) ?? now;
  }
  return { start, totalMs: Math.max(1e3, end - start) };
}
function ratioAt(item, at, firstSeen) {
  const end = Date.parse(item.scheduled_at);
  const { start, totalMs } = barWindow(item, end, at, firstSeen);
  const elapsedMs = Math.min(Math.max(at - start, 0), totalMs);
  return {
    totalRatio: elapsedMs / totalMs,
    count: Math.max(1, Math.ceil(totalMs / BAR_UNIT_MS))
  };
}
function barSegments(item, now, firstSeen) {
  return ratioAt(item, now, firstSeen);
}
function frozenBarSegments(item, frozenLeftMs, firstSeen, renderedAt) {
  const end = Date.parse(item.scheduled_at);
  const pausedAt = Date.parse(item.paused_at ?? "");
  const exactLeftMs = !Number.isNaN(end) && !Number.isNaN(pausedAt) ? end - pausedAt : void 0;
  const windowSec = item.window_seconds ?? item.after_seconds;
  if (windowSec === void 0 || windowSec <= 0) {
    const exact = Number.isNaN(pausedAt) ? end - Math.floor(frozenLeftMs / 1e3) * 1e3 : pausedAt;
    return ratioAt(item, Number.isNaN(exact) ? end : exact, firstSeen);
  }
  const totalMs = Math.max(1e3, windowSec * 1e3);
  let leftMs = Math.min(Math.max(exactLeftMs ?? frozenLeftMs, 0), totalMs);
  if (renderedAt !== void 0 && !Number.isNaN(pausedAt) && pausedAt > renderedAt) {
    leftMs = Math.min(leftMs + (pausedAt - renderedAt), totalMs);
  }
  const elapsedMs = Math.min(Math.max(totalMs - leftMs, 0), totalMs);
  return {
    totalRatio: elapsedMs / totalMs,
    count: Math.max(1, Math.ceil(totalMs / BAR_UNIT_MS))
  };
}
function planBarAnimation(totalMs, elapsedMs) {
  if (!Number.isFinite(totalMs) || totalMs <= 0) return void 0;
  const raw = Number.isFinite(elapsedMs) ? elapsedMs : 0;
  const clamped = Math.min(Math.max(raw, 0), totalMs);
  const elapsed = clamped === 0 ? 0 : clamped;
  if (elapsed >= totalMs) return void 0;
  return {
    durationMs: totalMs,
    // -0 会在 CSS 里序列化成难看的 "-0ms"，故显式归零
    delayMs: elapsed === 0 ? 0 : -elapsed
  };
}

// src/client/components/ScheduleDock.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
function formatCountdown(ms) {
  const total = Math.max(0, Math.round(ms / 1e3));
  const h = Math.floor(total / 3600);
  const m = Math.floor(total % 3600 / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
function ariaValueNow(ratio) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const percent = clamped * 100;
  const cap = clamped < 1 ? 100 - 10 ** -1 : 100;
  return Math.min(percent, cap).toFixed(1);
}
function progressText(t, percent, detail) {
  return `${t("progressElapsed", { percent })}${detail}`;
}
function prefersReducedMotion() {
  try {
    return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
}
function planBarAnimationFor(item, now, firstSeen) {
  const end = Date.parse(item.scheduled_at);
  if (!Number.isFinite(end)) return void 0;
  const { start, totalMs } = barWindow(item, end, now, firstSeen);
  return planBarAnimation(totalMs, now - start);
}
function useReducedMotion() {
  const [reduced, setReduced] = (0, import_react10.useState)(() => prefersReducedMotion());
  (0, import_react10.useEffect)(() => {
    let query;
    try {
      query = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
    } catch {
      query = void 0;
    }
    if (query === void 0 || typeof query.addEventListener !== "function") return void 0;
    const onChange = () => setReduced(prefersReducedMotion());
    query.addEventListener("change", onChange);
    return () => query?.removeEventListener("change", onChange);
  }, []);
  return reduced;
}
function useBarProbes(schedules, wallClock) {
  const [firstSeen, setFirstSeen] = (0, import_react10.useState)(() => /* @__PURE__ */ new Map());
  (0, import_react10.useEffect)(() => {
    setFirstSeen((current) => {
      let changed = false;
      const next = new Map(current);
      for (const item of schedules) {
        if (!next.has(item.id)) {
          next.set(item.id, Date.now());
          changed = true;
        }
      }
      for (const id of [...next.keys()]) {
        if (!schedules.some((item) => item.id === id)) {
          next.delete(id);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [schedules]);
  const lastActiveAtRef = (0, import_react10.useRef)(/* @__PURE__ */ new Map());
  (0, import_react10.useEffect)(() => {
    const current = lastActiveAtRef.current;
    let next;
    for (const item of schedules) {
      if (item.status === "paused") continue;
      const prev = current.get(item.id);
      if (prev !== void 0 && wallClock <= prev) continue;
      next ??= new Map(current);
      next.set(item.id, wallClock);
    }
    for (const id of current.keys()) {
      if (schedules.some((item) => item.id === id)) continue;
      next ??= new Map(current);
      next.delete(id);
    }
    if (next !== void 0) lastActiveAtRef.current = next;
  }, [schedules, wallClock]);
  return { firstSeen, lastActiveAt: lastActiveAtRef.current };
}
var deleteLine2 = (id) => `/user-schedule-delete ${JSON.stringify({ id })}`;
var editLine = (id, prompt) => `/user-schedule-edit ${JSON.stringify({ id, prompt })}`;
var steerLine = (id) => `/user-schedule-steer-now ${JSON.stringify({ id })}`;
var STEER_CONFIRM_WINDOW_MS = 2600;
var pauseLine = (id) => `/user-schedule-pause ${JSON.stringify({ id })}`;
var resumeLine = (uid) => `/user-schedule-resume ${JSON.stringify({ uid })}`;
function canPause(item, now) {
  if (item.status === "paused") return false;
  if (item.kind !== "after") return false;
  const epoch = Date.parse(item.scheduled_at);
  return Number.isFinite(epoch) && epoch > now;
}
function ScheduleDock({ callCommand, loadImage, peekImage, localMediaUrl, sessionId, useProjection, renderFactorySlot, t: seatT, schedulerScope }) {
  const { tr: t } = useSchedT(void 0, seatT);
  const { progressBarStyle } = useSchedulerSettings(schedulerScope);
  const projection = typeof useProjection === "function" ? useProjection("userSchedules") : void 0;
  const [dismissedPaused, setDismissedPaused] = (0, import_react10.useState)(/* @__PURE__ */ new Set());
  (0, import_react10.useEffect)(() => {
    const live = projection?.schedules;
    if (live === void 0) return;
    setDismissedPaused((current) => {
      if (current.size === 0) return current;
      let changed = false;
      const nextSet = new Set(current);
      for (const item of live) {
        if (item.status !== "paused" && nextSet.delete(item.id)) changed = true;
      }
      return changed ? nextSet : current;
    });
  }, [projection]);
  const [promptOverrides, setPromptOverrides] = (0, import_react10.useState)(/* @__PURE__ */ new Map());
  (0, import_react10.useEffect)(() => {
    const live = projection?.schedules;
    if (live === void 0 || promptOverrides.size === 0) return;
    setPromptOverrides((current) => {
      if (current.size === 0) return current;
      let changed = false;
      const nextMap = new Map(current);
      for (const [id, text] of current) {
        const item = live.find((s) => s.id === id);
        if (item === void 0 || item.prompt === text) {
          nextMap.delete(id);
          changed = true;
        }
      }
      return changed ? nextMap : current;
    });
  }, [projection, promptOverrides]);
  const schedules = (0, import_react10.useMemo)(
    () => (projection?.schedules ?? []).filter((item) => !(item.status === "paused" && dismissedPaused.has(item.id))).map((item) => {
      const override = promptOverrides.get(item.id);
      return override === void 0 ? item : { ...item, prompt: override };
    }).sort(
      (a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at)
    ),
    [projection, dismissedPaused, promptOverrides]
  );
  const now = useNow(schedules.length === 0 || sessionId === void 0 ? 0 : 1e3);
  const reducedMotion = useReducedMotion();
  const [collapsed, setCollapsed] = (0, import_react10.useState)(true);
  const listId = (0, import_react10.useId)();
  const [busyId, setBusyId] = (0, import_react10.useState)(null);
  const [editingId, setEditingId] = (0, import_react10.useState)(null);
  const [editingText, setEditingText] = (0, import_react10.useState)("");
  const [editErr, setEditErr] = (0, import_react10.useState)(null);
  const [saving, setSaving] = (0, import_react10.useState)(false);
  const [steerDone, setSteerDone] = (0, import_react10.useState)(/* @__PURE__ */ new Set());
  const [steerErr, setSteerErr] = (0, import_react10.useState)(/* @__PURE__ */ new Map());
  const [steerUnconfirmed, setSteerUnconfirmed] = (0, import_react10.useState)(/* @__PURE__ */ new Set());
  (0, import_react10.useEffect)(() => {
    const live = projection?.schedules;
    if (live === void 0) return;
    const present = new Set(live.filter((item) => item.status !== "paused").map((item) => item.id));
    setSteerDone((current) => {
      if (current.size === 0) return current;
      let changed = false;
      const next2 = new Set(current);
      for (const id of current) {
        if (!present.has(id)) {
          next2.delete(id);
          changed = true;
        }
      }
      return changed ? next2 : current;
    });
  }, [projection]);
  (0, import_react10.useEffect)(() => {
    if (steerDone.size === 0) return void 0;
    const timer = window.setTimeout(() => {
      const live = projection?.schedules;
      if (live === void 0) return;
      const present = new Set(live.filter((item) => item.status !== "paused").map((item) => item.id));
      setSteerUnconfirmed((current) => {
        let changed = false;
        const next2 = new Set(current);
        for (const id of steerDone) {
          if (present.has(id) && !next2.has(id)) {
            next2.add(id);
            changed = true;
          }
          if (!present.has(id) && next2.delete(id)) changed = true;
        }
        return changed ? next2 : current;
      });
    }, STEER_CONFIRM_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [steerDone, projection]);
  const [pauseErr, setPauseErr] = (0, import_react10.useState)(/* @__PURE__ */ new Map());
  const wallClock = Date.now();
  const { firstSeen, lastActiveAt } = useBarProbes(schedules, wallClock);
  (0, import_react10.useEffect)(() => {
    if (editingId === null) return;
    if (schedules.some((item) => item.id === editingId)) return;
    setEditingId(null);
    setEditingText("");
    setEditErr(null);
    setSaving(false);
  }, [editingId, schedules]);
  (0, import_react10.useEffect)(() => {
    setEditingId(null);
    setEditingText("");
    setEditErr(null);
    setSaving(false);
  }, [sessionId]);
  const busy = busyId !== null || saving;
  const releaseBusy = (id) => {
    setBusyId((current) => current === id ? null : current);
  };
  const interactionActive = editingId !== null || busy;
  const expanded = schedules.length === 1 || !collapsed || interactionActive;
  const [phaseNonce, setPhaseNonce] = (0, import_react10.useState)(0);
  const wasExpandedRef = (0, import_react10.useRef)(expanded);
  (0, import_react10.useEffect)(() => {
    if (!expanded) {
      wasExpandedRef.current = false;
      return;
    }
    if (wasExpandedRef.current) return;
    wasExpandedRef.current = true;
    setPhaseNonce((value) => value + 1);
  }, [expanded]);
  const [dockStack, setDockStack] = (0, import_react10.useState)({ attachesAbove: false, hasBelow: false });
  const stopProbeRef = (0, import_react10.useRef)(null);
  const rootRef = (0, import_react10.useCallback)((node) => {
    stopProbeRef.current?.();
    stopProbeRef.current = null;
    if (node === null) {
      setDockStack({ attachesAbove: false, hasBelow: false });
      return;
    }
    let last = { attachesAbove: false, hasBelow: false };
    const measure = () => {
      const view = node.ownerDocument.defaultView ?? window;
      const probe = {
        display: (element) => view.getComputedStyle(element).display,
        visible: (element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 || rect.height > 0;
        },
        marginBottom: (element) => Number.parseFloat(view.getComputedStyle(element).marginBottom)
      };
      const next2 = evaluateDockStack(node, probe);
      if (next2.attachesAbove !== last.attachesAbove || next2.hasBelow !== last.hasBelow) {
        last = next2;
        setDockStack(next2);
      }
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(node);
    const anchor = node.closest('[data-slot="conversation.input.dock"]');
    if (anchor !== null && anchor.getClientRects().length > 0) observer?.observe(anchor);
    const timer = window.setInterval(measure, 500);
    stopProbeRef.current = () => {
      observer?.disconnect();
      window.clearInterval(timer);
    };
  }, []);
  (0, import_react10.useEffect)(() => {
    if (!expanded) {
      wasExpandedRef.current = false;
      return;
    }
    if (wasExpandedRef.current) return;
    wasExpandedRef.current = true;
    setPhaseNonce((value) => value + 1);
  }, [expanded]);
  if (schedules.length === 0 || sessionId === void 0) return null;
  const next = schedules[0];
  if (next === void 0) return null;
  const handleCancel = (id, status) => {
    setBusyId(id);
    const restore = () => {
      setDismissedPaused((current) => {
        if (!current.has(id)) return current;
        const nextSet = new Set(current);
        nextSet.delete(id);
        return nextSet;
      });
    };
    if (status === "paused") {
      setDismissedPaused((current) => new Set(current).add(id));
    }
    void callCommand(sessionId, deleteLine2(id)).then((outcome) => {
      if (!outcome.matched) restore();
    }).catch(restore).finally(() => releaseBusy(id));
  };
  const handleSteer = (item) => {
    const id = item.id;
    const wasPaused = item.status === "paused";
    setBusyId(id);
    setSteerErr((current) => {
      const next2 = new Map(current);
      next2.delete(id);
      return next2;
    });
    void callCommand(sessionId, steerLine(id)).then((outcome) => {
      if (outcome.matched) {
        setSteerDone((current) => new Set(current).add(id));
        if (wasPaused) {
          setDismissedPaused((current) => new Set(current).add(id));
        }
      } else {
        setSteerErr((current) => new Map(current).set(id, t("editErrNotAccepted")));
      }
    }).catch(() => {
      setSteerErr((current) => new Map(current).set(id, t("editErrCommandFailed")));
    }).finally(() => releaseBusy(id));
  };
  const handleSteerRetry = (item) => {
    const id = item.id;
    setSteerUnconfirmed((current) => {
      if (!current.has(id)) return current;
      const next2 = new Set(current);
      next2.delete(id);
      return next2;
    });
    setSteerDone((current) => {
      if (!current.has(id)) return current;
      const next2 = new Set(current);
      next2.delete(id);
      return next2;
    });
    handleSteer(item);
  };
  const handlePause = (item) => {
    const id = item.id;
    if (!canPause(item, now)) return;
    setBusyId(id);
    setPauseErr((current) => {
      const next2 = new Map(current);
      next2.delete(id);
      return next2;
    });
    void callCommand(sessionId, pauseLine(id)).then((outcome) => {
      if (!outcome.matched) {
        setPauseErr((current) => new Map(current).set(id, t("editErrNotAccepted")));
      }
    }).catch(() => {
      setPauseErr((current) => new Map(current).set(id, t("editErrCommandFailed")));
    }).finally(() => releaseBusy(id));
  };
  const handleResume = (item) => {
    const uid = item.id;
    setBusyId(uid);
    setPauseErr((current) => {
      const next2 = new Map(current);
      next2.delete(uid);
      return next2;
    });
    void callCommand(sessionId, resumeLine(uid)).then((outcome) => {
      if (!outcome.matched) {
        setPauseErr((current) => new Map(current).set(uid, t("editErrNotAccepted")));
      }
    }).catch(() => {
      setPauseErr((current) => new Map(current).set(uid, t("editErrCommandFailed")));
    }).finally(() => releaseBusy(uid));
  };
  const startEdit = (item) => {
    setEditingId(item.id);
    setEditingText(item.prompt);
    setEditErr(null);
  };
  const cancelEdit = () => {
    setEditingId(null);
    setEditErr(null);
    setSaving(false);
  };
  const submitEdit = (item) => {
    const trimmed = editingText.trim();
    if (trimmed.length === 0) {
      setEditErr(t("editErrEmpty"));
      return;
    }
    setSaving(true);
    setEditErr(null);
    void callCommand(sessionId, editLine(item.id, trimmed)).then((outcome) => {
      if (!outcome.matched) {
        setEditErr(t("editErrFailed", { message: t("editErrNotAccepted") }));
        return;
      }
      if (item.status === "paused") {
        setPromptOverrides((current) => new Map(current).set(item.id, trimmed));
      }
      cancelEdit();
    }).catch(() => {
      setEditErr(t("editErrFailed", { message: t("editErrCommandFailed") }));
    }).finally(() => setSaving(false));
  };
  const renderRow = (item) => {
    const epoch = Date.parse(item.scheduled_at);
    const state = epoch <= now ? "overdue" : "scheduled";
    if (editingId === item.id) {
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("li", { className: "ss-dock-row", "data-ss-dock-row": item.id, children: [
        schedules.length === 1 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-lead", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconClock, { size: 14 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          InlineEditorCompat,
          {
            className: "ss-dock-edit-input",
            value: editingText,
            label: t("editTask"),
            onChange: setEditingText,
            onSave: () => submitEdit(item),
            onCancel: cancelEdit
          }
        ),
        editErr !== null && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-edit-err", role: "alert", children: editErr }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "ss-dock-actions", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.Tooltip, { label: t("editSave"), side: "bottom", delayMs: 500, ...tooltipPortalProps, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "button",
            {
              type: "button",
              className: "ss-dock-action",
              "aria-label": t("editSave"),
              disabled: busy || editingText.trim().length === 0,
              onClick: () => submitEdit(item),
              children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconCheck, { size: 14 })
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.Tooltip, { label: t("editCancel"), side: "bottom", delayMs: 500, ...tooltipPortalProps, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "button",
            {
              type: "button",
              className: "ss-dock-action",
              "aria-label": t("editCancel"),
              disabled: busy,
              onClick: cancelEdit,
              children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconClose, { size: 14 })
            }
          ) })
        ] })
      ] }, item.id);
    }
    const isPaused = item.status === "paused";
    const frozenLeft = isPaused ? (item.remaining_seconds ?? 0) * 1e3 : epoch - now;
    const countdownText = isPaused ? t("pausedLabel") : state === "overdue" ? t("dueAnyMoment") : `${t("countdownLeft")} ${formatCountdown(Math.max(0, frozenLeft))}`;
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
      "li",
      {
        className: `ss-dock-row${isPaused ? " ss-paused" : ""}`,
        "data-ss-dock-row": item.id,
        children: [
          schedules.length === 1 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-lead", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconClock, { size: 14 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(DockAttachments, { item, t, sessionId, loadImage, peekImage, localMediaUrl }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "ss-dock-preview", children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "ss-dock-row-line", children: [
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-row-time", children: formatHhmm(epoch, detectTimeZone()) }),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: `ss-dock-row-countdown${!isPaused && state === "overdue" ? " ss-due" : ""}`, children: countdownText }),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(DockPrompt, { text: item.prompt, renderFactorySlot })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              MultiBar,
              {
                item,
                now: wallClock,
                firstSeen,
                t,
                frozen: isPaused,
                frozenLeftMs: frozenLeft,
                renderedAt: lastActiveAt.get(item.id) ?? wallClock,
                reducedMotion,
                phaseNonce,
                label: `${formatHhmm(epoch, detectTimeZone())} ${item.prompt}`,
                valueText: countdownText
              }
            ),
            (steerErr.get(item.id) ?? pauseErr.get(item.id)) !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-steer-err", children: steerErr.get(item.id) ?? pauseErr.get(item.id) }),
            steerUnconfirmed.has(item.id) && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "ss-dock-steer-warn", role: "status", children: [
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("steerUnconfirmed") }),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", className: "ss-dock-steer-retry", onClick: () => handleSteerRetry(item), children: t("steerRetry") })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            DockActions,
            {
              item,
              t,
              paused: isPaused,
              canPauseNow: canPause(item, now),
              busy,
              steerDone: steerDone.has(item.id),
              onEdit: () => startEdit(item),
              onPause: () => handlePause(item),
              onResume: () => handleResume(item),
              onDelete: () => handleCancel(item.id, isPaused ? "paused" : "active"),
              onSteer: () => handleSteer(item)
            }
          )
        ]
      },
      item.id
    );
  };
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
    "div",
    {
      ref: rootRef,
      className: `ss-dock-root${dockStack.attachesAbove ? " ss-dock-attach-above" : ""}${dockStack.hasBelow ? " ss-dock-has-below" : ""}`,
      "data-ss-dock": "",
      "data-bar-style": progressBarStyle,
      children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "ss-dock-body", children: [
        schedules.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
          "button",
          {
            type: "button",
            className: "ss-dock-header",
            "aria-expanded": expanded,
            "aria-controls": listId,
            disabled: interactionActive,
            onClick: () => setCollapsed((value) => !value),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-lead", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconClock, { size: 14 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-count", children: t("panelCount", { n: schedules.length }) }),
              !expanded && steerUnconfirmed.size > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-status", role: "status", children: t("statusUnconfirmed", { n: steerUnconfirmed.size }) }),
              !expanded && steerUnconfirmed.size === 0 && busy && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-status", role: "status", children: t("sending") }),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-chevron", "aria-hidden": "true", children: expanded ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconChevronDown, { size: 14 }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconChevronUp, { size: 14 }) })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("ul", { id: listId, className: "ss-dock-list", hidden: !expanded, children: schedules.map(renderRow) })
      ] })
    }
  );
}
function MultiBar({
  item,
  now,
  firstSeen,
  t,
  frozen = false,
  frozenLeftMs,
  renderedAt,
  reducedMotion,
  phaseNonce,
  label,
  valueText
}) {
  const frozenSeg = frozen ? frozenBarSegments(item, frozenLeftMs ?? 0, firstSeen, renderedAt) : void 0;
  const activeSeg = frozen ? void 0 : barSegments(item, now, firstSeen);
  const { totalRatio, count } = frozenSeg ?? activeSeg ?? { totalRatio: 0, count: 1 };
  const [phaseAt, setPhaseAt] = (0, import_react10.useState)(null);
  (0, import_react10.useEffect)(() => {
    setPhaseAt(frozen || reducedMotion ? null : now);
  }, [frozen, reducedMotion, phaseNonce]);
  const anim = frozen || reducedMotion ? void 0 : planBarAnimationFor(item, phaseAt ?? now, firstSeen);
  const fillStyle = anim === void 0 ? { width: `${totalRatio * 100}%` } : {
    /**
     * 只注入**参数**（CSS 变量），动画的组装交给 CSS（见 styles.ts）。
     *
     * 这样做的原因：动画声明留在 CSS 里，JS 不碰 `animationName` 等简写属性
     * ——否则会整条覆盖 CSS 的声明。当前只有进度推进一个动画，但保持这个
     * 分工，将来若再加纹理/状态动效不必回头改 JS。
     */
    ["--ss-bar-duration"]: `${anim.durationMs}ms`,
    // 负 delay 把播放头定位到挂载时刻的绝对相位；此后恒定不变
    // （重算会让动画多跳——见上方 `phaseAt` 注释）。
    ["--ss-bar-delay"]: `${anim.delayMs}ms`
  };
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
    "div",
    {
      className: `ss-dock-bars${count > 4 ? " ss-dock-bars-compact" : ""}`,
      role: "progressbar",
      "aria-valuemin": 0,
      "aria-valuemax": 100,
      "aria-valuenow": Number(ariaValueNow(totalRatio)),
      "aria-valuetext": progressText(t, ariaValueNow(totalRatio), valueText),
      "aria-label": label,
      children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "ss-dock-bar", children: [
        count > 1 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          "div",
          {
            className: "ss-dock-bar-divider",
            style: {
              backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent calc((100% - 1px) / ${count}), var(--ss-bar-divider, rgba(0,0,0,0.45)) calc((100% - 1px) / ${count}), var(--ss-bar-divider, rgba(0,0,0,0.45)) calc(100% / ${count}))`
            }
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "ss-dock-bar-fill", style: fillStyle })
      ] })
    }
  );
}
function DockActions({
  item,
  t,
  paused,
  canPauseNow,
  busy,
  steerDone,
  onEdit,
  onPause,
  onResume,
  onDelete,
  onSteer
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "ss-dock-actions", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.Tooltip, { label: t("editTask"), side: "bottom", delayMs: 500, ...tooltipPortalProps, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      "button",
      {
        type: "button",
        className: "ss-dock-action",
        "aria-label": t("editTask"),
        disabled: busy,
        onClick: onEdit,
        children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconEdit, { size: 14 })
      }
    ) }),
    paused ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.Tooltip, { label: t("resumeTask"), side: "bottom", delayMs: 500, ...tooltipPortalProps, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      "button",
      {
        type: "button",
        className: "ss-dock-action",
        "aria-label": t("resumeTask"),
        disabled: busy,
        onClick: onResume,
        children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconPlay, { size: 14 })
      }
    ) }) : (
      /* 不可用的原因走宿主那套分工：Tooltip `disabled` 抑制气泡，原生 `title` 承载原因，
       * `aria-label` 只留动作名——避免同一句话在气泡与读屏里各念一遍。 */
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.Tooltip, { label: t("pauseTask"), side: "bottom", delayMs: 500, ...tooltipPortalProps, disabled: !canPauseNow, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "button",
        {
          type: "button",
          className: "ss-dock-action",
          "aria-label": t("pauseTask"),
          title: canPauseNow ? void 0 : t("pauseUnsupportedKind"),
          disabled: !canPauseNow || busy,
          onClick: onPause,
          children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconPause, { size: 14 })
        }
      ) })
    ),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.Tooltip, { label: t("deleteTask"), side: "bottom", delayMs: 500, ...tooltipPortalProps, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      "button",
      {
        type: "button",
        className: "ss-dock-action",
        "aria-label": t("deleteTask"),
        disabled: busy,
        onClick: onDelete,
        children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconTrash, { size: 14 })
      }
    ) }),
    item.kind !== "every" && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.Tooltip, { label: steerDone ? t("steerAlreadySent") : t("steerTask"), side: "bottom", delayMs: 500, ...tooltipPortalProps, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      "button",
      {
        type: "button",
        className: `ss-dock-action ss-dock-action-steer${steerDone ? " ss-done" : ""}`,
        "aria-label": steerDone ? t("steerAlreadySent") : t("steerTask"),
        disabled: busy || steerDone,
        onClick: onSteer,
        children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IconSend, { size: 14 })
      }
    ) })
  ] });
}
var DOCK_TEXT_FACTS = { collapseWhitespace: true, trimWhitespace: true };
var DOCK_TEXT_WHITESPACE = /\s+/gu;
function DockPrompt({
  text,
  renderFactorySlot
}) {
  const projected = (0, import_react10.useMemo)(() => {
    if (renderFactorySlot === void 0) return text;
    try {
      return renderFactorySlot("conversation.user.text", {
        text,
        facts: DOCK_TEXT_FACTS,
        interactive: false,
        ellipsis: true
      }, { fallback: text }) ?? text;
    } catch {
      return text;
    }
  }, [text, renderFactorySlot]);
  const label = (0, import_react10.useMemo)(() => text.replace(DOCK_TEXT_WHITESPACE, " ").trim(), [text]);
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
    import_dsh_client_ui_primitives.Tooltip,
    {
      label,
      side: "top",
      delayMs: 500,
      ...tooltipClippedProps,
      ...tooltipPortalProps,
      children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-row-prompt", children: projected })
    }
  );
}
function DockAttachments({
  item,
  t,
  sessionId,
  loadImage,
  peekImage,
  localMediaUrl
}) {
  const blocks = item.attachments;
  if (blocks === void 0 || blocks.length === 0) return null;
  const canResolve = loadImage !== void 0 && sessionId !== void 0;
  const imageRenderable = (block) => canResolve || block.host_path !== void 0 && localMediaUrl?.(block.host_path) !== void 0;
  const shown = blocks.filter((block) => block.kind === "file" || imageRenderable(block));
  if (shown.length === 0) return null;
  const total = item.attachments_total ?? blocks.length;
  const extra = total - blocks.length;
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "ss-dock-attachments", "data-ss-dock-attachments": item.id, children: [
    shown.map((block, index) => (
      // 同一附件可能被多次写法逐条复用，key 用「引用 + 序号」保证同带内唯一。
      // ⚠️ 这里不能用 `ref` 当 prop 名——React 会把它当 callback ref 吃掉。
      block.kind === "image" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(DockThumb, { block, t, sessionId, loadImage, peekImage, localMediaUrl }, `${block.attachment_id}:${index}`) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(DockFileChip, { block, t }, `${block.attachment_id}:${index}`)
    )),
    extra > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-more", "data-ss-attach": "more", "aria-label": t("attachmentMore", { n: extra }), children: `+${extra}` })
  ] });
}
function DockThumb({
  block,
  t,
  sessionId,
  loadImage,
  peekImage,
  localMediaUrl
}) {
  const [url, setUrl] = (0, import_react10.useState)(null);
  const [failure, setFailure] = (0, import_react10.useState)(null);
  const blockRef = (0, import_react10.useRef)(block);
  blockRef.current = block;
  const attachmentId = block.attachment_id;
  const hostPath = block.host_path;
  const localUrl = hostPath === void 0 ? void 0 : localMediaUrl?.(hostPath);
  (0, import_react10.useEffect)(() => {
    if (localUrl !== void 0) return void 0;
    if (loadImage === void 0 || sessionId === void 0) return void 0;
    const cached = peekImage?.(sessionId, blockRef.current);
    if (cached !== void 0) {
      setUrl(cached);
      return void 0;
    }
    let alive = true;
    loadImage(sessionId, blockRef.current).then(
      (resolved) => {
        if (alive) setUrl(resolved);
      },
      (error) => {
        if (alive) setFailure(classifyAttachmentFailure(error));
      }
    );
    return () => {
      alive = false;
    };
  }, [attachmentId, sessionId, loadImage, localUrl]);
  if (localUrl !== void 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("img", { className: "ss-dock-thumb", "data-ss-attach": "image", src: localUrl, alt: t("attachmentImage") });
  }
  if (loadImage === void 0 || sessionId === void 0) return null;
  if (url !== null) {
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("img", { className: "ss-dock-thumb", "data-ss-attach": "image", src: url, alt: t("attachmentImage") });
  }
  if (failure !== null) {
    const pending = failure === "pending-send";
    const label = pending ? t("attachmentPendingSend") : t("attachmentUnavailable");
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
      "span",
      {
        className: "ss-dock-file ss-dock-thumb-fallback",
        "data-ss-attach": pending ? "image-pending-send" : "image-unavailable",
        "aria-label": label,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-file-name", children: label }),
          block.bytes !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-file-size", children: fileSizeTextCompat(block.bytes) })
        ]
      }
    );
  }
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-thumb", "data-ss-attach": "pending", "aria-hidden": "true" });
}
function DockFileChip({
  block,
  t
}) {
  const name2 = block.name ?? "";
  const label = name2.length > 0 ? t("attachmentFile", { name: name2 }) : t("attachmentFile", { name: "" }).trim();
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "ss-dock-file", "data-ss-attach": "file", "aria-label": label, title: name2.length > 0 ? name2 : void 0, children: [
    name2.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-file-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(FileTypeIconCompat, { path: name2, size: 16 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-file-name", children: name2 }),
    block.bytes !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "ss-dock-file-size", children: fileSizeTextCompat(block.bytes) })
  ] });
}

// src/client/components/SchedulerSettingsCard.tsx
var import_react11 = require("react");
var import_react_dom2 = require("react-dom");

// src/client/presence/host-dom.ts
var FIBER_MAX_DEPTH = 8;
var HOST_DOM = Object.freeze({
  /**
   * 侧栏树里的行：会话行与工作区行都会命中，靠下面的 `workspaceRowAttr` 区分。
   *
   * ⚠️ 这里原来还要求 `[draggable="true"]`，**那个假设已经被实测证伪**：0.1.7 起宿主把
   * 会话行改成 `draggable="false"`，于是只剩工作区行命中、再被排除规则剔干净，badge 在
   * 6 个受支持代次里的 4 个上整块不出现（2026-10-28 真 GUI 矩阵：selectorRows=11 /
   * badgeable=0 / badges=0，而同轮 indexSize=1 说明数据面根本没漂——纯 DOM 假设过期）。
   *
   * 现在只押**一个**假设：`aria-expanded` 区分会话行与工作区行，它在全部 6 代都成立。
   * 被删掉的 `draggable` 正是断掉的那一个。放宽后可能误命中的其它 treeitem 由
   * `sessionIdOfRow` 的 fiber 反查自然过滤——拿不到会话 id 就不标注，宁可不标也不误标。
   */
  sessionRow: '[role="treeitem"]',
  /**
   * 工作区行带这个属性、会话行不带：用它把工作区行排除掉。
   * ⚠️ 这是**排除**规则，命中即 `continue`，不是筛选条件。
   */
  workspaceRowAttr: "aria-expanded",
  /** 行首 slot 内的「进行中」orb 图标：存在即 badge 插到 slot 之后，否则塞进 slot。 */
  slotIcon: "svg",
  /**
   * 状态点的前导属性：`aria-hidden="true"` **且带 `data-state`** 才是宿主的状态点。
   *
   * ⚠️ 这里原来还要求 `dot.tagName === statusDotTag`（`'SPAN'`），**已被真 DOM 证伪**
   * （issue #153，2026-11-11，0.2.2-rc.1 真 GUI）：宿主 `StateDot` 是**按档位换元素**的——
   * 空闲出 `SPAN[data-state="idle"]`，进行中的那两条出的是 **`svg[data-state="ongoing"]`**
   * （spinner）。按标签筛的后果是：进行中的卡片里一条状态行都"认不出"，插件行连**追加**
   * 都不会发生。所以读侧只看属性，不看标签名；`statusDotTag` 这个键保留是给产出侧
   * （我们自己的点）与 `tests/presence-drift.test.mjs` 的断言用的，**不再参与识别**。
   */
  statusDotTag: "SPAN",
  statusDotAttr: "aria-hidden",
  statusDotValue: "true",
  /**
   * 状态点携带档位的属性名（结构化判据，见 {@link hostRowState}）。
   * 实测取值：`idle` / `ongoing` / `warning` / `done`（宿主 `sessionStatuses` 的闭合链）。
   */
  statusDotStateAttr: "data-state",
  /** 「空闲」那一档的结构化值：判空闲**只认它**，文案白名单是属性缺席时的退路。 */
  idleStateValue: "idle",
  /**
   * 从 body 直系浮层往下最多钻几层去找状态行容器。
   *
   * 实测层级（issue #153）：浮层 → 卡片壳 → `hoverContent`（状态行的父容器）= 2 层。
   * 留到 5 是给宿主以后多包一层留余量，同时保证「扫不到卡片就安静跳过」——
   * 深度上限是**防御**，不是把猜测范围扩大。
   */
  statusHostMaxDepth: 5,
  /**
   * 宿主 `status.idle` 的文案白名单：**只在 `data-state` 缺席时兜底**（见 {@link isIdleRow}）。
   *
   * 首选判据是结构化的——真 DOM 实测（2026-11-11 真 GUI）空闲行的状态点是
   * `SPAN[data-state="idle"]`，档位写在属性上，与界面语言无关，所以中文宿主、英文宿主
   * 走同一条判据。这份白名单存在的唯一理由是：宿主早先的代次（以及 StateDot 若哪天去掉
   * `data-state`）拿不到档位，那时只能退回文案。
   *
   * ⚠️ **这条退路有多脆弱就怎么写清楚**：八种语言的值是从宿主 bundle 的 locale 表里逐条
   * 抄下来的（`"status.idle"` 的全部取值），宿主改字、加语言、或把「空闲」换成语境不同的
   * 近义词，白名单就认不出来——后果是**退回追加**（宿主原行 + 插件行并列，即 #153 修复前
   * 的形状），属安全侧：宁可少合并，也不会把「进行中」误当空闲替换掉。
   * 反过来它也有误判面：若宿主某档位的**文案**恰好等于这里某个值而档位不是 idle，我们会
   * 替换掉不该替换的行——所以白名单只在 `data-state` 完全拿不到时启用，有属性就不看文案。
   */
  idleLabels: [
    "空闲",
    "Idle",
    "待機中",
    "inactivo",
    "Inactif",
    "Leerlauf",
    "Простой",
    "Inativo"
  ],
  /**
  * 侧栏树的容器：`querySelectorAll` 与 `MutationObserver` 都挂到它上面，**不挂 `document.body`**。
  *
  * ## 为什么必须收窄（issue #192）
  *
  * 挂在 `document.body { childList: true, subtree: true }` 上，等于把**整个应用**的
  * 每一次 DOM 变化都变成一次扫描请求：流式输出期间宿主 React 反复重建文本节点，
  * `childList` mutation 是连续的，60ms 去抖窗口必然被填满 ⇒ **每秒约 16 次全量扫描**，
  * 而扫描本身是「全文档 `querySelectorAll` + 每行 fiber 反查 + 摘要重算」。
  * badge 要标注的行只在侧栏里，正文区的任何变化都与它无关。
  *
  * ## 为什么是 `[role="tree"]` 而不是某个类名
  *
  * 类名是宿主内部实现（随时改名），`role` 是无障碍语义的一部分，宿主自己也要靠它
  * 让读屏认识这棵树。实测（2026-12-02 真 GUI 0.2.2-rc.5）：侧栏 `nav "Global panels"`
  * 下就是 `tree "Sessions"`，会话行是它的 `treeitem` 子节点 —— 与 `sessionRow` 的
  * `[role="treeitem"]` 同属一套语义，**不是猜的**。
  *
  * ⚠️ 但「用 `[role="tree"]` 收窄」建立在一个新假设上：这棵树的 DOM 变化覆盖了
  * badge 需要感知的全部变化。宿主若把行挪出树、或换容器语义，收窄就会**漏扫**
  * （比扫多了更糟：badge 静默不更新）。所以：
  *   - 找不到容器时**不注册 observer**（退回既有 30s tick + 订阅驱动，行为等同收窄前
  *     但只是低频），并复用 `reportSidebarDrift` 的告警通道；
  *   - `tests/presence-perf-and-off.test.mjs` 钉住「观察目标是容器而非 body」。
  */
  sidebarTree: '[role="tree"]',
  /** fiber 反查：React 内部 key 的前缀与会话 id 的前缀。 */
  fiberKeyPrefix: "__reactFiber$",
  sessionIdPrefix: "session-"
});
function sessionIdOfRow(row) {
  return sessionIdOfNode(row);
}
function sessionIdOfHoverCard(card) {
  return sessionIdOfNode(card);
}
function sessionIdOfNode(element) {
  const host = element;
  const fiberKey = Object.keys(host).find((key) => key.startsWith(HOST_DOM.fiberKeyPrefix));
  if (fiberKey === void 0) return void 0;
  let fiber = host[fiberKey];
  for (let depth = 0; fiber !== void 0 && depth < FIBER_MAX_DEPTH; depth += 1, fiber = fiber.return) {
    const node = fiber.memoizedProps?.node;
    const id = node?.id;
    if (typeof id === "string" && id.startsWith(HOST_DOM.sessionIdPrefix)) return id;
  }
  return void 0;
}

// src/client/presence/badge.ts
var BADGE_CLASS = "ss-presence";
var CLOCK_SVG_CLASSIC = '<svg width="10" height="10" viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true"><g class="ss-presence-ring"><rect x="0" y="0" width="2" height="2"/><rect x="4" y="0" width="2" height="2"/><rect x="8" y="0" width="2" height="2"/><rect x="8" y="4" width="2" height="2"/><rect x="8" y="8" width="2" height="2"/><rect x="4" y="8" width="2" height="2"/><rect x="0" y="8" width="2" height="2"/><rect x="0" y="4" width="2" height="2"/></g><g class="ss-presence-hand"><rect x="4" y="2" width="2" height="2"/><rect x="6" y="4" width="2" height="2"/></g></svg>';
var CLOCK_FACE_R = 9.5;
var CLOCK_FACE_CIRCUMFERENCE = 2 * Math.PI * CLOCK_FACE_R;
var CLOCK_SVG_MODERN = `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle class="ss-clock-track" cx="12" cy="12" r="${CLOCK_FACE_R}"/><circle class="ss-clock-prog" cx="12" cy="12" r="${CLOCK_FACE_R}" stroke-dasharray="${CLOCK_FACE_CIRCUMFERENCE.toFixed(3)}" stroke-dashoffset="${CLOCK_FACE_CIRCUMFERENCE.toFixed(3)}" transform="rotate(-90 12 12)"/><g class="ss-clock-hand"><line class="ss-clock-hand-h" x1="12" y1="12" x2="12" y2="6.5"/><line class="ss-clock-hand-m" x1="12" y1="12" x2="17" y2="12"/></g></svg>`;
var CLOCK_FACE_R_OFFICIAL = 6.5;
var CLOCK_FACE_CIRCUMFERENCE_OFFICIAL = 2 * Math.PI * CLOCK_FACE_R_OFFICIAL;
var CLOCK_SVG_OFFICIAL = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle class="ss-clock-track" cx="8" cy="8" r="${CLOCK_FACE_R_OFFICIAL}" vector-effect="non-scaling-stroke"/><circle class="ss-clock-prog" cx="8" cy="8" r="${CLOCK_FACE_R_OFFICIAL}" vector-effect="non-scaling-stroke" stroke-dasharray="${CLOCK_FACE_CIRCUMFERENCE_OFFICIAL.toFixed(3)}" stroke-dashoffset="${CLOCK_FACE_CIRCUMFERENCE_OFFICIAL.toFixed(3)}" transform="rotate(-90 8 8)"/><path class="ss-clock-hand" d="M8 4V8.5L11 10" vector-effect="non-scaling-stroke"/></svg>`;
var hhmmFormatter = new Intl.DateTimeFormat(void 0, { hour: "2-digit", minute: "2-digit", hour12: false });
var dateFormatter = new Intl.DateTimeFormat(void 0, { month: "short", day: "numeric" });
var formatHhmm2 = (epoch) => hhmmFormatter.format(epoch);
var formatDate = (epoch) => dateFormatter.format(epoch);
function labelsFor(dict13) {
  return {
    imminent: dict13.dueAnyMoment,
    minutes: (m) => format(dict13.relMinutes, { m }),
    hours: (h) => format(dict13.relHours, { h }),
    tomorrow: (time) => format(dict13.relTomorrow, { time }),
    clock: (time) => format(dict13.relClock, { time }),
    date: (date, time) => format(dict13.relDate, { date, time })
  };
}
function findBadge(row) {
  for (const child of Array.from(row.children)) {
    if (child.classList.contains(BADGE_CLASS)) return child;
    const inside = child.querySelector(`:scope > .${BADGE_CLASS}`);
    if (inside !== null) return inside;
  }
  return null;
}
function clockSvgOf(style) {
  if (style === "classic") return CLOCK_SVG_CLASSIC;
  if (style === "official") return CLOCK_SVG_OFFICIAL;
  return CLOCK_SVG_MODERN;
}
function applyBadge(row, ctx) {
  const sessionId = sessionIdOfRow(row);
  if (sessionId === void 0) return;
  const entry = ctx.index.get(sessionId);
  const existing = findBadge(row);
  if (entry === void 0) {
    existing?.remove();
    return;
  }
  const { dict: dict13, now } = ctx;
  const state = badgeStateFor(entry.nextAt, now);
  const time = entry.nextAt === void 0 ? "" : relativeFireLabel(entry.nextAt, now, labelsFor(dict13), formatHhmm2, formatDate);
  const allPaused = entry.nextAt === void 0 && entry.pausedCount > 0;
  const aria = allPaused ? format(dict13.presencePausedAria, { n: entry.count }) : state === "overdue" ? format(dict13.presenceOverdueAria, { n: entry.count }) : format(dict13.presenceBadgeAria, { n: entry.count, time });
  const tooltip = allPaused ? format(dict13.presencePausedTooltip, { n: entry.count }) : state === "overdue" ? format(dict13.presenceOverdueTooltip, { n: entry.count }) : format(dict13.presenceTooltip, { n: entry.count, time });
  const progress = progressOf(entry, now);
  const clockStyle = ctx.clockStyleOf();
  if (existing !== null) {
    if (existing.dataset.state !== state) existing.dataset.state = state;
    if (existing.getAttribute("aria-label") !== aria) existing.setAttribute("aria-label", aria);
    if (existing.getAttribute("title") !== tooltip) existing.setAttribute("title", tooltip);
    if (existing.dataset.icon !== clockStyle) {
      existing.dataset.icon = clockStyle;
      existing.innerHTML = clockSvgOf(clockStyle);
    }
    applyProgress(existing, progress);
    return;
  }
  const slot = row.firstElementChild;
  if (slot === null) return;
  const beside = slot.querySelector(HOST_DOM.slotIcon) !== null;
  const badge = document.createElement("span");
  badge.className = beside ? `${BADGE_CLASS} ${BADGE_CLASS}-beside` : BADGE_CLASS;
  badge.dataset.state = state;
  badge.dataset.icon = clockStyle;
  badge.setAttribute("role", "img");
  badge.setAttribute("aria-label", aria);
  badge.setAttribute("title", tooltip);
  badge.innerHTML = clockSvgOf(clockStyle);
  applyProgress(badge, progress);
  if (beside) slot.after(badge);
  else slot.append(badge);
}
function applyProgress(badge, ratio) {
  const arc = badge.querySelector(".ss-clock-prog");
  if (arc === null) return;
  if (ratio === void 0) {
    arc.style.display = "none";
    return;
  }
  if (arc.style.display === "none") arc.style.display = "";
  const radius = Number.parseFloat(arc.getAttribute("r") ?? "");
  const circumference = Number.isFinite(radius) && radius > 0 ? 2 * Math.PI * radius : CLOCK_FACE_CIRCUMFERENCE;
  arc.style.strokeDashoffset = String(circumference * (1 - ratio));
}
function clearBadges() {
  for (const badge of Array.from(document.querySelectorAll(`.${BADGE_CLASS}`))) badge.remove();
}

// src/client/presence/hover-card.ts
var HOVER_ROW_CLASS = "ss-hover-status";
var ADOPTED_ROW_SELECTOR = "[data-ss-adopted]";
function findHoverCard() {
  for (const card of Array.from(document.body.children)) {
    if (!(card instanceof HTMLElement)) continue;
    const statusHost = findStatusHost(card);
    if (statusHost === null) continue;
    const sessionId = sessionIdOfHoverCard(card);
    if (sessionId === void 0) continue;
    return { card, statusHost, sessionId };
  }
  return null;
}
function findStatusHost(root) {
  const limit = HOST_DOM.statusHostMaxDepth;
  const walk = (el, depth) => {
    if (depth > limit) return null;
    if (Array.from(el.children).some(isHostStatusRow)) return el;
    for (const child of Array.from(el.children)) {
      if (!(child instanceof HTMLElement)) continue;
      const found = walk(child, depth + 1);
      if (found !== null) return found;
    }
    return null;
  };
  return walk(root, 0);
}
function isHostStatusRow(child) {
  if (child.classList.contains(HOVER_ROW_CLASS)) return false;
  if (child.children.length < 2) return false;
  const dot = child.firstElementChild;
  if (dot === null) return false;
  if (dot.getAttribute(HOST_DOM.statusDotAttr) !== HOST_DOM.statusDotValue) return false;
  return (child.textContent ?? "").trim().length > 0;
}
function hostRowState(row) {
  const dot = row.firstElementChild;
  if (dot === null) return void 0;
  const raw = dot.getAttribute(HOST_DOM.statusDotStateAttr);
  return raw === null || raw === "" ? void 0 : raw;
}
function isIdleRow(row, allowTextFallback) {
  const state = hostRowState(row);
  if (state !== void 0) return state === HOST_DOM.idleStateValue;
  if (!allowTextFallback) return false;
  const text = (row.lastElementChild?.textContent ?? "").trim();
  return HOST_DOM.idleLabels.some((label) => text === label);
}
function findIdleRow(statusHost) {
  const children = Array.from(statusHost.children);
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    const host = child;
    if (host.dataset.ssAdopted === "idle") return host;
    if (!isHostStatusRow(child)) continue;
    if (isIdleRow(child, index > 0)) return child;
  }
  return null;
}
function applyHoverCard(ctx) {
  const found = findHoverCard();
  if (found === null) return;
  const { statusHost, sessionId } = found;
  const existing = statusHost.querySelector(`:scope > .${HOVER_ROW_CLASS}`);
  const entry = ctx.index.get(sessionId);
  if (entry === void 0) {
    existing?.remove();
    restoreIdleRow(statusHost);
    return;
  }
  const { label } = hoverScheduleStatus(entry, ctx.now, labelsFor(ctx.dict), ctx.dict, formatHhmm2, formatDate);
  const state = badgeStateFor(entry.nextAt, ctx.now);
  const idleRow = findIdleRow(statusHost);
  if (idleRow !== null) {
    existing?.remove();
    adoptIdleRow(idleRow, label, state);
    return;
  }
  restoreIdleRow(statusHost);
  if (existing !== null) {
    const text2 = existing.lastElementChild;
    if (text2 !== null && text2.textContent !== label) text2.textContent = label;
    if (existing.dataset.state !== state) existing.dataset.state = state;
    return;
  }
  const row = document.createElement("div");
  row.className = HOVER_ROW_CLASS;
  row.dataset.state = state;
  const dot = document.createElement("span");
  dot.setAttribute("aria-hidden", "true");
  dot.className = "ss-hover-status-dot";
  const text = document.createElement("span");
  text.textContent = label;
  row.append(dot, text);
  statusHost.append(row);
}
function adoptIdleRow(row, label, state) {
  const host = row;
  const text = row.lastElementChild;
  if (host.dataset.ssAdopted !== "idle") {
    if (text !== null) host.dataset.ssIdleLabel = text.textContent ?? "";
    host.dataset.ssAdopted = "idle";
  }
  if (text !== null && text.textContent !== label) text.textContent = label;
  host.dataset.ssState = state;
}
function restoreAdoptedRow(row) {
  const host = row;
  if (host.dataset.ssAdopted !== "idle") return;
  const text = host.lastElementChild;
  if (text !== null) text.textContent = host.dataset.ssIdleLabel ?? "";
  delete host.dataset.ssAdopted;
  delete host.dataset.ssIdleLabel;
  delete host.dataset.ssState;
}
function restoreIdleRow(statusHost) {
  for (const child of Array.from(statusHost.children)) restoreAdoptedRow(child);
}
function clearHoverCardLayer() {
  for (const row of Array.from(document.querySelectorAll(`.${HOVER_ROW_CLASS}`))) row.remove();
  for (const row of Array.from(document.querySelectorAll(ADOPTED_ROW_SELECTOR))) restoreAdoptedRow(row);
}

// src/client/presence/drift.ts
var sidebarDriftWarned = false;
function reportSidebarDrift(remindedSessions, matched, badgeable) {
  if (sidebarDriftWarned) return;
  sidebarDriftWarned = true;
  try {
    console.warn(
      `dsh-later: 侧栏 badge 未注入——选择器 \`${HOST_DOM.sessionRow}\` 命中 ${matched} 行，但排除带 \`${HOST_DOM.workspaceRowAttr}\` 的工作区行后**可标注 0 行**（badgeable=${badgeable}），而摘要里有 ${remindedSessions} 个带定时提醒的会话。这不是「用户没有提醒」，而是本模块的结构探测对不上宿主 DOM（宿主侧栏很可能已改版）。排查只看 src/client/presence/host-dom.ts 顶部的 HOST_DOM 耦合块：逐条核对行选择器与 ${HOST_DOM.workspaceRowAttr} 排除规则。（本轮漂移只提示一次；一旦重新有可标注行即复位，下次改版会再提示。）`
    );
  } catch {
  }
}
function resetSidebarDrift() {
  sidebarDriftWarned = false;
}

// src/client/clock-icon-style.ts
function isClockIconStyle(raw) {
  return raw === "auto" || raw === "official" || raw === "modern" || raw === "classic";
}
function isResolvedClockIconStyle(raw) {
  return raw === "official" || raw === "modern" || raw === "classic";
}
function clockIconStyleForVersion(version) {
  if (typeof version !== "string") return void 0;
  const match = /^v?(\d+)\.(\d+)\.\d+(?:[-+].*)?$/.exec(version.trim());
  if (match === null) return void 0;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major > 0 || minor >= 3) return "official";
  if (minor === 2) return "modern";
  return "classic";
}
function readBootReleaseVersion(globalScope = globalThis) {
  if (globalScope === null || typeof globalScope !== "object") return void 0;
  const boot = globalScope.__DSH_BOOT__;
  if (boot === null || typeof boot !== "object") return void 0;
  const release = boot.release;
  if (release === null || typeof release !== "object") return void 0;
  const version = release.version;
  return typeof version === "string" && version.length > 0 ? version : void 0;
}
function resolveClockIconStyle(setting, env) {
  if (isResolvedClockIconStyle(setting)) return setting;
  if (env === void 0) return "modern";
  const fromVersion = clockIconStyleForVersion(env.version);
  if (fromVersion !== void 0) return fromVersion;
  return env.configForms === true ? "modern" : "classic";
}

// src/client/session-presence.ts
var SCAN_DEBOUNCE_MS = 60;
var STATE_TICK_MS = 3e4;
function currentIndex(summary) {
  return summary.getSnapshot();
}
function mountSessionPresence(options) {
  const { summary, locale, getClockIconStyle } = options;
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => void 0;
  }
  const clockStyleOf = () => resolveClockIconStyle(getClockIconStyle?.());
  let index = /* @__PURE__ */ new Map();
  let scanTimer;
  let disposed = false;
  const dictForNow = () => dictFor(locale?.getSnapshot().active);
  const rowScope = () => document.querySelector(HOST_DOM.sidebarTree) ?? document;
  const rowOfBadge = (badge) => {
    let node = badge.parentElement;
    for (let depth = 0; node !== null && depth < 3; depth += 1) {
      if (node.matches?.(HOST_DOM.sessionRow)) return node;
      node = node.parentElement;
    }
    return null;
  };
  const isInjected = (selector) => document.querySelectorAll(selector).length > 0;
  const hasInjectedNodes = () => isInjected(`.${BADGE_CLASS}`) || isInjected(`.${HOVER_ROW_CLASS}`) || isInjected(ADOPTED_ROW_SELECTOR);
  const scan = () => {
    if (disposed) return;
    index = currentIndex(summary);
    if (index.size === 0 && !hasInjectedNodes()) return;
    const dict13 = dictForNow();
    const now = Date.now();
    const rows = Array.from(rowScope().querySelectorAll(HOST_DOM.sessionRow));
    const badgeable = rows.filter((row) => !row.hasAttribute(HOST_DOM.workspaceRowAttr));
    if (badgeable.length > 0) {
      resetSidebarDrift();
    } else if (index.size > 0) {
      reportSidebarDrift(index.size, rows.length, badgeable.length);
    }
    const badgeCtx = { index, now, dict: dict13, clockStyleOf };
    for (const row of badgeable) {
      applyBadge(row, badgeCtx);
    }
    applyHoverCard({ index, now, dict: dict13 });
  };
  const scheduleScan = () => {
    if (disposed || scanTimer !== void 0) return;
    scanTimer = setTimeout(() => {
      scanTimer = void 0;
      scan();
    }, SCAN_DEBOUNCE_MS);
  };
  const unsubscribeSummary = summary.subscribe(scheduleScan);
  const unsubscribeLocale = locale?.subscribe(scheduleScan);
  const unsubscribeSettings = options.settings?.subscribe(scheduleScan);
  const observed = document.querySelector(HOST_DOM.sidebarTree);
  function scanOrNarrow() {
    narrowToTree();
    scheduleScan();
  }
  const treeObserver = new MutationObserver(scheduleScan);
  const bodyObserver = new MutationObserver(() => scanOrNarrow());
  let narrowed = observed !== null;
  const narrowToTree = () => {
    if (narrowed) return;
    const tree = document.querySelector(HOST_DOM.sidebarTree);
    if (tree === null) return;
    narrowed = true;
    treeObserver.observe(tree, { childList: true, subtree: true });
    bodyObserver.disconnect();
    bodyObserver.observe(document.body, { childList: true, subtree: false });
  };
  if (observed !== null) {
    treeObserver.observe(observed, { childList: true, subtree: true });
    bodyObserver.observe(document.body, { childList: true, subtree: false });
  } else {
    bodyObserver.observe(document.body, { childList: true, subtree: true });
  }
  const tickRefresh = () => {
    if (disposed) return;
    index = currentIndex(summary);
    if (index.size === 0) return;
    const dict13 = dictForNow();
    const now = Date.now();
    const badgeCtx = { index, now, dict: dict13, clockStyleOf };
    for (const badge of Array.from(document.querySelectorAll(`.${BADGE_CLASS}`))) {
      const row = rowOfBadge(badge);
      if (row !== null) applyBadge(row, badgeCtx);
    }
    applyHoverCard({ index, now, dict: dict13 });
  };
  const stateTick = setInterval(tickRefresh, STATE_TICK_MS);
  scheduleScan();
  return () => {
    disposed = true;
    if (scanTimer !== void 0) clearTimeout(scanTimer);
    clearInterval(stateTick);
    treeObserver.disconnect();
    bodyObserver.disconnect();
    unsubscribeSummary();
    unsubscribeLocale?.();
    unsubscribeSettings?.();
    clearBadges();
    clearHoverCardLayer();
  };
}

// src/client/components/SchedulerSettingsCard.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
function ClockIconPreview({ style, autoStyle }) {
  const resolved = resolveClockIconStyle(style === "auto" ? autoStyle : style);
  const svg = resolved === "classic" ? CLOCK_SVG_CLASSIC : resolved === "official" ? CLOCK_SVG_OFFICIAL : CLOCK_SVG_MODERN;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-presence", "data-icon": resolved, "aria-hidden": "true", dangerouslySetInnerHTML: { __html: svg } });
}
function ProgressBarPreview({ style }) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-pv-bar", "data-bar-style": style, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-pv-barFill" }) });
}
function BubbleMarkerPreview({ marker }) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "ss-pv-bubble", "data-marker": marker, "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-pv-bubbleBody" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-pv-bubbleMark", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(IconClock, { size: 10 }) })
  ] });
}
function ButtonPlacementPreview({ placement }) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "ss-pv-composer", "data-placement": placement, "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-pv-composerField" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(IconClock, { size: 10, className: "ss-pv-composerClock" })
  ] });
}
function PresencePreview({ presence }) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "ss-pv-row", "data-presence": presence, "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-pv-rowDot" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-pv-rowLabel" }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-pv-rowBadge", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(IconClock, { size: 10 }) })
  ] });
}
function EnumSelect({
  id,
  options,
  value,
  disabled,
  invalid,
  label,
  labelOf,
  preview,
  onChange
}) {
  const [open, setOpen] = (0, import_react11.useState)(false);
  const [activeIndex, setActiveIndex] = (0, import_react11.useState)(0);
  const rootRef = (0, import_react11.useRef)(null);
  const listRef = (0, import_react11.useRef)(null);
  const [anchorBox, setAnchorBox] = (0, import_react11.useState)(null);
  const listId = `${id}-listbox`;
  const selectedIndex = Math.max(0, options.indexOf(value));
  const measureAnchor = (0, import_react11.useCallback)(() => {
    if (typeof window === "undefined") return;
    const trigger = rootRef.current?.firstElementChild;
    if (trigger === null || trigger === void 0) return;
    const box = trigger.getBoundingClientRect();
    setAnchorBox({ top: box.top, left: box.left, width: box.width, bottom: box.bottom });
  }, []);
  (0, import_react11.useEffect)(() => {
    if (!open || typeof document === "undefined") return void 0;
    const onPointerDown = (event) => {
      const root = rootRef.current;
      const list = listRef.current;
      if (event.target instanceof Node && (root !== null && root.contains(event.target) || list !== null && list.contains(event.target))) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);
  (0, import_react11.useLayoutEffect)(() => {
    if (!open) {
      setAnchorBox(null);
      return void 0;
    }
    if (typeof window === "undefined") return void 0;
    measureAnchor();
    const onChange2 = () => measureAnchor();
    window.addEventListener("scroll", onChange2, true);
    window.addEventListener("resize", onChange2);
    return () => {
      window.removeEventListener("scroll", onChange2, true);
      window.removeEventListener("resize", onChange2);
    };
  }, [open, measureAnchor]);
  const openMenu = () => {
    if (disabled) return;
    setActiveIndex(selectedIndex);
    setOpen(true);
  };
  const closeMenu = () => setOpen(false);
  const choose = (option) => {
    closeMenu();
    if (option !== value) onChange(option);
  };
  const move = (delta) => {
    if (options.length === 0) return;
    setActiveIndex((current) => (current + delta + options.length) % options.length);
  };
  const onTriggerKeyDown = (event) => {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openMenu();
      else move(event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      if (!open) return;
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) openMenu();
      else choose(options[activeIndex] ?? value);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key === "Tab" && open) {
      closeMenu();
    }
  };
  const activeOption = options[activeIndex] ?? value;
  const menuBody = (style) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "div",
    {
      className: "ss-select-menu",
      role: "listbox",
      id: listId,
      "aria-label": label,
      ref: listRef,
      style,
      children: options.map((option, index) => {
        const selected = option === value;
        const active = index === activeIndex;
        return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "button",
          {
            type: "button",
            role: "option",
            id: `${id}-option-${option}`,
            "aria-selected": selected,
            "data-value": option,
            tabIndex: -1,
            "data-active": active ? "true" : void 0,
            className: "ss-select-option",
            onMouseEnter: () => setActiveIndex(index),
            onMouseDown: (event) => event.preventDefault(),
            onClick: () => choose(option),
            children: [
              preview !== void 0 ? preview(option) : null,
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-select-optionText", children: labelOf(option) }),
              selected ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(IconCheck, { size: 14, className: "ss-select-check" }) : null
            ]
          },
          option
        );
      })
    }
  );
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-select", ref: rootRef, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
      "button",
      {
        type: "button",
        id,
        role: "combobox",
        "aria-haspopup": "listbox",
        "aria-expanded": open,
        "aria-controls": listId,
        "aria-activedescendant": open ? `${id}-option-${activeOption}` : void 0,
        "aria-label": label,
        "aria-invalid": invalid || void 0,
        className: invalid ? "ss-input ss-select-trigger ss-inputInvalid" : "ss-input ss-select-trigger",
        disabled,
        onClick: () => open ? closeMenu() : openMenu(),
        onKeyDown: onTriggerKeyDown,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "ss-select-value", children: [
            preview !== void 0 ? preview(value) : null,
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-select-valueText", children: labelOf(value) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
            IconChevronDown,
            {
              size: 14,
              className: open ? "ss-select-chevron ss-select-chevronOpen" : "ss-select-chevron"
            }
          )
        ]
      }
    ),
    open ? anchorBox === null ? menuBody({}) : (0, import_react_dom2.createPortal)(
      menuBody({
        position: "fixed",
        top: `${anchorBox.bottom + 4}px`,
        left: `${anchorBox.left}px`,
        width: `${anchorBox.width}px`,
        // 底下放不下就翻到触发器上方。
        ...typeof window !== "undefined" && anchorBox.bottom + 4 + 240 > window.innerHeight && anchorBox.top > 240 ? { top: "auto", bottom: `${window.innerHeight - anchorBox.top + 4}px` } : {}
      }),
      document.body
    ) : null
  ] });
}
function optionLabelToken(fieldKey, option) {
  if (!option.includes("-")) return option;
  return option.replace(/-([a-z])/g, (_all, ch) => ch.toUpperCase());
}
var SECTIONS = [
  {
    /**
     * 外观段：**默认折叠**。
     *
     * 这 7 个字段全是「调一次就不再管」的视觉偏好（按钮显隐与位置、徽标、图标风格、
     * 气泡标记、进度条风格、侧栏状态）。常开时设置页首屏被它们占满，「容量限制」与「时间设置」
     * 这些真正会反复调的东西被挤到下面——这正是 `dsh-suggest-ghost` 把它的外观段
     * 默认折叠的同一个理由（见其 `settings-card.tsx` 的 `appearanceOpen` 注释）。
     *
     * 折叠不等于「藏起来就找不到」：标题行始终可见，点一下就展开。
     */
    id: "appearance",
    titleKey: "sectionAppearance",
    layout: "stack",
    collapsible: true,
    fields: [
      {
        kind: "boolean",
        key: "showButton",
        labelKey: "showButtonLabel",
        hintKey: "showButtonHint",
        defaultValue: true
      },
      {
        /**
         * 按钮挂左侧还是右侧（两档）。
         *
         * 默认值必须是 `right`——那是本插件一直以来的位置，改默认等于替用户改界面。
         * 两档对应宿主两个既有插槽（`conversation.input.left` / `.right`），切换是
         * **重新注册**条目而不是挪 DOM：落点由宿主 `renderSlot` 的调用位置决定，
         * CSS 只能排同组次序。挂载器 `index.tsx` 的 `syncComposerMount` 负责重挂。
         */
        kind: "enum",
        key: "buttonPlacement",
        labelKey: "buttonPlacementLabel",
        hintKey: "buttonPlacementHint",
        options: ["right", "left"],
        defaultValue: "right"
      },
      {
        // 与 showButton 同为「纯显隐」：关掉只是不再向 dsh-group-status 登记 facet，
        // 提醒本身照触发。默认开（与 host Config 同源），且**只有显式 false 才关**。
        kind: "boolean",
        key: "showInGroupBadge",
        labelKey: "showInGroupBadgeLabel",
        hintKey: "showInGroupBadgeHint",
        defaultValue: true
      },
      {
        kind: "enum",
        key: "clockIconStyle",
        labelKey: "clockIconStyleLabel",
        hintKey: "clockIconStyleHint",
        options: ["auto", "official", "modern", "classic"],
        defaultValue: "auto"
      },
      {
        kind: "enum",
        key: "bubbleMarker",
        labelKey: "bubbleMarkerLabel",
        hintKey: "bubbleMarkerHint",
        options: ["left", "meta", "hover", "off"],
        defaultValue: "left"
      },
      {
        /**
         * 进度条风格（官方同步 / 原外观）。
         *
         * 默认 `official`：与宿主官方 `Progress` 同款轨道（8px 高、8px 圆角、
         * `.5px` 描边、`bg-base` 轨道底（官方分段条 `pending` 的底色）、非暂停流光）。`classic` 是原外观
         * （6px 胶囊 + `corner-shape: round` + `interactive-bg-hover`）。
         * 切换即时生效：`ScheduleDock` 订阅同一条设置轨道，根元素挂
         * `data-bar-style`，CSS 只靠它选档。
         */
        kind: "enum",
        key: "progressBarStyle",
        labelKey: "progressBarStyleLabel",
        hintKey: "progressBarStyleHint",
        options: ["official", "classic"],
        defaultValue: "official"
      },
      {
        /**
         * 侧栏 presence 档位（issue #193）。
         *
         * 只给两端（现状 / 全关）：中间那档「只挂 badge、不动宿主悬停卡」依赖 #153
         * 「把宿主空闲文案换成插件文案」那条产品决策是否保留，没拍板之前不实现。
         *
         * `off` 是**保存即生效**的：客户端订阅这条轨道后立刻卸载
         * （`index.tsx` 的 `syncPresenceMount`），不依赖刷新页面。
         */
        kind: "enum",
        key: "presence",
        labelKey: "presenceLabel",
        hintKey: "presenceHint",
        options: ["sidebar-and-hover", "off"],
        defaultValue: "sidebar-and-hover"
      }
    ]
  },
  {
    /**
     * 容量限制：`maxSchedules` / `allowLongPrompts` / `maxPromptChars`。
     *
     * 这三个原本和外观项挤在同一个 `display` 段里：想调外观的人要滚过 3 个数字格，
     * 想调配额的人要跳过 6 行开关。它们与「看起来怎样」无关，回答的是「允许多少」，
     * 所以单独成段而不是塞回外观。
     *
     * **不折叠**：配额是用户会反复改的运维项，藏起来等于每次多点一下。
     */
    id: "limits",
    titleKey: "sectionLimits",
    layout: "stack",
    fields: [
      { kind: "number", key: "maxSchedules", labelKey: "maxSchedulesLabel", hintKey: "maxSchedulesHint", defaultValue: 100 },
      {
        kind: "boolean",
        key: "allowLongPrompts",
        labelKey: "allowLongPromptsLabel",
        hintKey: "allowLongPromptsHint",
        // 与 host schema 的 default(false) 一致：默认**关**，上限恒为 1000。
        defaultValue: false
      },
      {
        kind: "number",
        key: "maxPromptChars",
        labelKey: "maxPromptCharsLabel",
        hintKey: "maxPromptCharsHint",
        // 与 host schema 的 DEFAULT_MAX_PROMPT_CHARS 一致。
        defaultValue: 1e3,
        requiresEnabled: "allowLongPrompts"
      }
    ]
  },
  {
    id: "time",
    titleKey: "sectionTime",
    layout: "grid",
    fields: [
      { kind: "time", key: "workStart", labelKey: "workStartLabel", hintKey: "smartWindowHint" },
      { kind: "time", key: "workEnd", labelKey: "workEndLabel" },
      { kind: "time", key: "lunchStart", labelKey: "lunchStartLabel" },
      { kind: "time", key: "lunchEnd", labelKey: "lunchEndLabel" },
      { kind: "time", key: "eveningEnd", labelKey: "eveningEndLabel" }
    ]
  },
  {
    id: "delivery",
    titleKey: "sectionDelivery",
    layout: "stack",
    fields: [
      {
        kind: "enum",
        key: "steerDelivery",
        labelKey: "steerDeliveryLabel",
        hintKey: "steerDeliveryHint",
        options: ["followup", "steer"],
        defaultValue: "followup"
      },
      {
        kind: "boolean",
        key: "confirmDelivery",
        labelKey: "confirmDeliveryLabel",
        hintKey: "confirmDeliveryHint",
        defaultValue: true
      },
      {
        kind: "enum",
        key: "onUnconfirmed",
        labelKey: "onUnconfirmedLabel",
        hintKey: "onUnconfirmedHint",
        options: ["keep", "discard"],
        defaultValue: "keep"
      }
    ]
  },
  {
    id: "advanced",
    titleKey: "sectionAdvanced",
    layout: "stack",
    beta: true,
    fields: [
      {
        kind: "boolean",
        key: "advancedSyntax",
        labelKey: "advancedSyntaxLabel",
        hintKey: "advancedSyntaxHint",
        defaultValue: true
      }
    ]
  }
];
var FIELDS = SECTIONS.flatMap((s) => s.fields);
var TIME_KEYS = FIELDS.flatMap((field) => field.kind === "time" ? [field.key] : []);
var ORDER_MESSAGE_ID = "ss-window-order";
function SchedulerSettingsCard({ scope, t, surface, autoClockIconStyle }) {
  const [snapshot, setSnapshot] = (0, import_react11.useState)(() => scope.getSnapshot());
  const [failed, setFailed] = (0, import_react11.useState)(false);
  (0, import_react11.useEffect)(() => {
    const initial = scope.getSnapshot();
    setSnapshot(initial);
    if (initial.status === "ready") setFailed(false);
  }, [scope]);
  (0, import_react11.useEffect)(() => {
    return scope.subscribe(() => {
      const snap = scope.getSnapshot();
      setSnapshot(snap);
      if (snap.status === "ready") {
        setFailed(false);
      }
    });
  }, [scope]);
  if (snapshot.status === "unavailable") return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_jsx_runtime5.Fragment, {});
  if (snapshot.status !== "ready") {
    if (snapshot.status === "loading") return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "ss-hint", children: t("loading") });
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "ss-hint", children: t("unavailable") });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    SchedulerSettingsForm,
    {
      scope,
      t,
      surface,
      autoClockIconStyle,
      snapshot,
      failed,
      setFailed
    }
  );
}
function SchedulerSettingsForm({ scope, t, surface, autoClockIconStyle, snapshot, failed, setFailed }) {
  const [pending, setPending] = (0, import_react11.useState)({});
  const [saving, setSaving] = (0, import_react11.useState)(false);
  const [helpOpen, setHelpOpen] = (0, import_react11.useState)({});
  const [openSections, setOpenSections] = (0, import_react11.useState)({});
  const SHOW_SETTINGS_KEY2 = "dsh-later:show-settings-section";
  const [showSettings, setShowSettings] = (0, import_react11.useState)(() => {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(SHOW_SETTINGS_KEY2) === "true";
  });
  const toggleShowSettings = () => {
    const next = !showSettings;
    setShowSettings(next);
    if (typeof localStorage !== "undefined") {
      if (next) localStorage.setItem(SHOW_SETTINGS_KEY2, "true");
      else localStorage.removeItem(SHOW_SETTINGS_KEY2);
    }
  };
  (0, import_react11.useEffect)(() => {
    setPending({});
  }, [scope]);
  const value = snapshot.value ?? {};
  const base = snapshot.base ?? {};
  const user = snapshot.user;
  const writable = snapshot.writable === true;
  const isUserOverridden = (key) => user !== void 0 && typeof user === "object" && Object.prototype.hasOwnProperty.call(user, key);
  const displayValue = (field) => {
    const p = pending[field.key];
    if (p !== void 0) return p.value;
    if (field.kind === "number") {
      const v2 = value[field.key];
      return v2 === void 0 ? "" : String(v2);
    }
    if (field.kind === "boolean") {
      const v2 = value[field.key];
      return v2 ?? field.defaultValue ? "true" : "false";
    }
    if (field.kind === "enum") {
      const v2 = value[field.key];
      return typeof v2 === "string" ? v2 : field.defaultValue;
    }
    const v = value[field.key];
    return v ?? "";
  };
  const baselineValue = (field) => {
    if (field.kind === "number") {
      const v2 = base[field.key];
      return String(v2 ?? field.defaultValue);
    }
    if (field.kind === "boolean") {
      const v2 = base[field.key];
      return v2 ?? field.defaultValue ? "true" : "false";
    }
    if (field.kind === "enum") {
      const v2 = base[field.key];
      return typeof v2 === "string" ? v2 : field.defaultValue;
    }
    const v = base[field.key];
    return v ?? "";
  };
  const dirty = Object.keys(pending).length > 0 && Object.values(pending).some((p) => p !== void 0);
  const previews = {
    clockIconStyle: (option) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ClockIconPreview, { style: option, autoStyle: autoClockIconStyle ?? "modern" }),
    progressBarStyle: (option) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ProgressBarPreview, { style: option }),
    bubbleMarker: (option) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(BubbleMarkerPreview, { marker: option }),
    buttonPlacement: (option) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ButtonPlacementPreview, { placement: option }),
    presence: (option) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(PresencePreview, { presence: option })
  };
  const validate = (field, raw) => {
    if (field.kind === "number") {
      if (raw.trim().length === 0) return t("invalidLabel");
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 1 || !Number.isInteger(num)) return t("invalidLabel");
      return null;
    }
    if (field.kind === "boolean") return null;
    if (field.kind === "enum") return field.options.includes(raw) ? null : t("invalidLabel");
    if (raw.trim().length === 0) return null;
    if (!isValidHhmm(raw)) return t("invalidTimeLabel");
    return null;
  };
  const setFieldPending = (key, value2, reset) => {
    setPending((current) => ({ ...current, [key]: { value: value2, reset } }));
  };
  const handleFieldEdit = (field, raw) => {
    setFieldPending(field.key, raw, false);
    setFailed(false);
  };
  const handleResetField = (field) => {
    setFieldPending(field.key, baselineValue(field), true);
    setFailed(false);
  };
  const handleDiscard = (0, import_react11.useCallback)(() => {
    setPending({});
    setFailed(false);
  }, []);
  const effectiveOf = (key) => {
    const field = FIELDS.find((entry) => entry.key === key);
    return field === void 0 ? "" : displayValue(field);
  };
  const confirmEnabled = effectiveOf("confirmDelivery") !== "false";
  const allowLongEnabled = effectiveOf("allowLongPrompts") === "true";
  const isGateLocked = (field) => "requiresEnabled" in field && field.requiresEnabled === "allowLongPrompts" && !allowLongEnabled;
  const windowDraft = () => {
    const raw = {};
    for (const key of TIME_KEYS) {
      const text = effectiveOf(key);
      if (text.trim().length > 0) raw[key] = text;
    }
    return pickSmartWindowFields(raw);
  };
  const orderViolation = firstOrderViolation(windowDraft());
  const orderBlocked = orderViolation !== null && TIME_KEYS.some((key) => pending[key] !== void 0);
  const isOrderFlagged = (field) => orderViolation !== null && (orderViolation[0] === field.key || orderViolation[1] === field.key);
  const handleSave = (0, import_react11.useCallback)(async () => {
    if (!dirty || saving || !writable || orderBlocked) return;
    setSaving(true);
    setFailed(false);
    try {
      for (const [key, p] of Object.entries(pending)) {
        if (p === void 0) continue;
        if (p.reset) {
          await scope.unset(key);
          continue;
        }
        if (p.value.trim().length === 0) {
          await scope.unset(key);
          continue;
        }
        const field = FIELDS.find((entry) => entry.key === key);
        if (field !== void 0 && isGateLocked(field) && validate(field, p.value) !== null) continue;
        const coerced = field?.kind === "number" ? Number(p.value) : field?.kind === "boolean" ? p.value === "true" : p.value;
        await scope.set(key, coerced);
      }
      setPending({});
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }, [scope, pending, dirty, saving, writable, allowLongEnabled, orderBlocked]);
  const invalidField = (field) => {
    if (isGateLocked(field)) return null;
    const p = pending[field.key];
    if (p === void 0) return null;
    return validate(field, p.value);
  };
  const anyInvalid = FIELDS.some((field) => invalidField(field) !== null);
  const saveDisabled = !dirty || saving || !writable || anyInvalid || orderBlocked;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-settings-form", children: [
    !writable && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-hint", role: "status", children: t("readOnly") }),
    surface === "detail" && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "ss-section", "aria-labelledby": "ss-section-display-toggle", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h3", { className: "ss-section-heading", id: "ss-section-display-toggle", children: t("sectionDisplayToggle") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "ss-section-fields", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-toggle-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "ss-label-group", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("label", { className: "ss-toggle-label", htmlFor: "ss-show-settings", children: t("showInSettings") }) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
            "button",
            {
              type: "button",
              id: "ss-show-settings",
              role: "switch",
              "aria-checked": showSettings,
              "aria-label": t("showInSettings"),
              className: "ss-toggle-switch",
              onClick: toggleShowSettings
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-toggle-description", children: t("showInSettingsHint") })
      ] }) })
    ] }),
    SECTIONS.map((section) => {
      const isCollapsible = section.collapsible === true;
      const isOpen = isCollapsible ? openSections[section.id] === true : true;
      const heading = isCollapsible ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "button",
        {
          type: "button",
          id: `ss-section-${section.id}`,
          className: "ss-section-toggle",
          "aria-expanded": isOpen,
          "aria-controls": `ss-section-body-${section.id}`,
          onClick: () => setOpenSections((prev) => ({ ...prev, [section.id]: !isOpen })),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-section-toggleText", children: t(section.titleKey) }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-section-toggleMeta", children: format(t("sectionItemCount"), { n: section.fields.length }) }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
              IconChevronDown,
              {
                size: 14,
                className: isOpen ? "ss-section-chevron ss-section-chevronOpen" : "ss-section-chevron"
              }
            )
          ]
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("h3", { className: "ss-section-heading", id: `ss-section-${section.id}`, children: [
        t(section.titleKey),
        section.beta === true ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-section-beta", "aria-label": t("betaBadgeAria"), children: t("betaBadge") }) : null
      ] });
      return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "section",
        {
          className: isCollapsible ? "ss-section ss-sectionCollapsible" : "ss-section",
          "aria-labelledby": `ss-section-${section.id}`,
          children: [
            heading,
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
              "div",
              {
                id: isCollapsible ? `ss-section-body-${section.id}` : void 0,
                className: section.layout === "grid" ? "ss-section-fields ss-section-fieldsGrid" : "ss-section-fields",
                hidden: isCollapsible && !isOpen ? true : void 0,
                children: section.fields.map((field) => {
                  const invalid = invalidField(field);
                  const isTime = field.kind === "time";
                  const orderFlagged = isOrderFlagged(field);
                  const labelKey = field.labelKey;
                  const hintKey = field.hintKey;
                  const userHas = isUserOverridden(field.key);
                  const fieldId = `ss-${field.key}`;
                  const helpHint = hintKey !== void 0 && t(hintKey).length > 0;
                  const gateLocked = isGateLocked(field);
                  const badges = userHas ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "ss-card-badges", children: [
                    Tag === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "ss-card-badge", children: t("overriddenLabel") }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Tag, { tone: "neutral", children: t("overriddenLabel") }),
                    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "ss-card-reset",
                        disabled: !writable || saving,
                        onClick: () => handleResetField(field),
                        children: t("resetLabel")
                      }
                    )
                  ] }) : null;
                  if (field.kind === "boolean") {
                    const checked = displayValue(field) !== "false";
                    return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-toggle-row", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "ss-label-group", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("label", { htmlFor: fieldId, className: "ss-toggle-label", children: t(labelKey) }) }),
                        badges,
                        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                          "button",
                          {
                            type: "button",
                            id: fieldId,
                            role: "switch",
                            "aria-checked": checked,
                            "aria-label": t(labelKey),
                            className: "ss-toggle-switch",
                            disabled: !writable || saving,
                            onClick: () => handleFieldEdit(field, checked ? "false" : "true")
                          }
                        )
                      ] }),
                      helpHint ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-toggle-description", children: t(hintKey) }) : null,
                      invalid !== null ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-card-invalid", role: "status", children: invalid }) : null
                    ] }, field.key);
                  }
                  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-card-fieldHead", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-label-group", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("label", { htmlFor: fieldId, className: "ss-card-label", children: t(labelKey) }),
                        helpHint && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                          "button",
                          {
                            type: "button",
                            className: helpOpen[field.key] === true ? "ss-help-btn ss-help-btnOpen" : "ss-help-btn",
                            "aria-label": format(t("helpAria"), { label: t(labelKey) }),
                            "aria-expanded": helpOpen[field.key] === true,
                            "aria-controls": `ss-help-${field.key}`,
                            onClick: () => setHelpOpen((prev) => ({ ...prev, [field.key]: !prev[field.key] })),
                            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(IconInfo, { size: 12 })
                          }
                        )
                      ] }),
                      badges
                    ] }),
                    field.kind === "enum" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                      EnumSelect,
                      {
                        id: fieldId,
                        options: field.options,
                        value: displayValue(field),
                        disabled: !writable || saving,
                        invalid: invalid !== null,
                        label: t(labelKey),
                        labelOf: (option) => t(`${field.key}Option_${optionLabelToken(field.key, option)}`),
                        preview: previews[field.key],
                        onChange: (next) => handleFieldEdit(field, next)
                      }
                    ) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                      "input",
                      {
                        id: fieldId,
                        type: isTime ? "time" : "text",
                        inputMode: isTime ? void 0 : "numeric",
                        className: invalid !== null || orderFlagged ? "ss-input ss-inputInvalid" : "ss-input",
                        "aria-invalid": invalid !== null || orderFlagged || void 0,
                        value: displayValue(field),
                        placeholder: field.kind === "number" ? String(field.defaultValue) : void 0,
                        disabled: !writable || saving || gateLocked,
                        "aria-describedby": gateLocked ? `ss-gate-${field.key}` : orderFlagged ? ORDER_MESSAGE_ID : void 0,
                        onChange: (event) => handleFieldEdit(field, event.target.value)
                      }
                    ),
                    gateLocked ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-card-gate", id: `ss-gate-${field.key}`, role: "status", children: t("maxPromptCharsLockedHint") }) : null,
                    invalid !== null ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-card-invalid", role: "status", children: invalid }) : null,
                    helpOpen[field.key] === true && hintKey !== void 0 && t(hintKey).length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { id: `ss-help-${field.key}`, role: "region", "aria-label": format(t("helpAria"), { label: t(labelKey) }), className: "ss-help", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: t(hintKey) }) }) : null,
                    field.key === "steerDelivery" && displayValue(field) === "steer" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-card-risk", role: "status", children: confirmEnabled ? t("steerRiskGuarded") : t("steerRiskUnguarded") }) : null,
                    field.key === "onUnconfirmed" && displayValue(field) === "discard" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-card-risk", role: "status", children: t("discardRisk") }) : null
                  ] }, field.key);
                })
              }
            ),
            section.fields.some((field) => field.kind === "time") && orderViolation !== null ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-card-invalid", id: ORDER_MESSAGE_ID, role: "status", children: t("smartWindowOrderHint") }) : null
          ]
        },
        section.id
      );
    }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "ss-card-footer", children: [
      failed && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "ss-card-failed", role: "status", children: t("saveFailed") }),
      dirty && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "button",
        {
          type: "button",
          className: "ss-card-discard",
          disabled: saving,
          onClick: handleDiscard,
          children: t("discard")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "button",
        {
          type: "button",
          className: "ss-card-save",
          disabled: saveDisabled,
          onClick: () => void handleSave(),
          children: saving ? t("saving") : t("save")
        }
      )
    ] })
  ] });
}

// src/client/components/LaterUserMessageView.tsx
var import_react12 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/later-message-source.ts
var LATER_FIELD = "later";
function normalizeCount(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}
function readLaterMarker(source) {
  if (source === null || typeof source !== "object") return void 0;
  const raw = source[LATER_FIELD];
  if (raw === null || typeof raw !== "object") return void 0;
  const record = raw;
  const version = record["v"];
  if (typeof version !== "number" || !Number.isFinite(version) || version < 1) return void 0;
  return {
    v: version,
    delivery: record["delivery"] === "every" ? "every" : "one-shot",
    count: normalizeCount(record["count"])
  };
}
var LATER_REMINDER_FIELD = "laterReminder";
function readLaterReminderMarker(source) {
  if (source === null || typeof source !== "object") return void 0;
  const raw = source[LATER_REMINDER_FIELD];
  if (raw === null || typeof raw !== "object") return void 0;
  const record = raw;
  const version = record["v"];
  if (typeof version !== "number" || !Number.isFinite(version) || version < 1) return void 0;
  const prompt = record["prompt"];
  return typeof prompt === "string" && prompt !== "" ? { v: version, prompt } : { v: version };
}

// src/client/components/LaterUserMessageView.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
var USER_CONTENT_FACTORY = "conversation.chat.user.content";
function resolveRowComponent(component) {
  if (typeof component === "function") return component;
  if (component !== null && typeof component === "object") {
    const type = component.type;
    if (typeof type === "function") return type;
  }
  return void 0;
}
function startOfLocalDay(time) {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}
function formatClock(time, dayStart, tr) {
  const date = new Date(time);
  const clock = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  if (startOfLocalDay(time) === dayStart) return clock;
  const sameYear = new Date(dayStart).getFullYear() === date.getFullYear();
  const params = { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() };
  return `${tr(sameYear ? "clockMd" : "clockYmd", params)} ${clock}`.trim();
}
function useLocalDay() {
  const [day, setDay] = (0, import_react12.useState)(() => startOfLocalDay(Date.now()));
  (0, import_react12.useEffect)(() => {
    let timer;
    const arm = () => {
      const now = Date.now();
      setDay(startOfLocalDay(now));
      const next2 = new Date(now);
      next2.setHours(24, 0, 0, 0);
      timer = setTimeout(arm, Math.max(1e3, next2.getTime() - now));
    };
    const next = new Date(Date.now());
    next.setHours(24, 0, 0, 0);
    timer = setTimeout(arm, Math.max(1e3, next.getTime() - Date.now()));
    return () => {
      if (timer !== void 0) clearTimeout(timer);
    };
  }, []);
  return day;
}
function markerText(marker, clock, tr) {
  const merged = marker !== void 0 && marker.count > 1;
  return {
    aria: tr("laterMarkerAria", { time: clock }),
    tip: merged ? tr("laterMarkerTooltipBatch", { time: clock, count: marker.count }) : tr("laterMarkerTooltip", { time: clock })
  };
}
function createLaterRowMarker(original, options) {
  const resolved = resolveRowComponent(original);
  if (resolved === void 0) return void 0;
  const renderOriginal = resolved;
  function MarkerCover({
    marker,
    style,
    time,
    content,
    children
  }) {
    const { tr } = useSchedT(options.locale);
    const day = useLocalDay();
    const [markOffset, setMarkOffset] = (0, import_react12.useState)(13);
    const mainRef = (0, import_react12.useRef)(null);
    const clock = formatClock(time ?? Date.now(), day, tr);
    const text = markerText(marker, clock, tr);
    const measure = (0, import_react12.useCallback)(() => {
      const main = mainRef.current;
      const attachments = main === null ? null : main.querySelector("[data-message-attachments]");
      setMarkOffset(attachments === null ? 13 : attachments.offsetHeight + 8 + 13);
    }, []);
    (0, import_react12.useLayoutEffect)(() => {
      measure();
    }, [measure, content, style]);
    (0, import_react12.useEffect)(() => {
      if (style !== "left" && style !== "hover") return void 0;
      if (typeof ResizeObserver === "undefined") return void 0;
      const main = mainRef.current;
      const attachments = main === null ? null : main.querySelector("[data-message-attachments]");
      if (attachments === null) return void 0;
      const observer = new ResizeObserver(() => {
        measure();
      });
      observer.observe(attachments);
      return () => {
        observer.disconnect();
      };
    }, [measure, style, content]);
    if (style === "meta") {
      return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "ss-later-meta-col", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "ss-later-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(IconClock, { size: 13 }),
          tr("laterMarkerMeta", { time: clock })
        ] }),
        children
      ] });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "ss-later-main", ref: mainRef, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        import_dsh_client_ui_primitives2.Tooltip,
        {
          label: text.tip,
          side: "left",
          delayMs: 200,
          maxWidth: 320,
          openOnClick: true,
          ...tooltipPortalProps,
          children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            "span",
            {
              className: "ss-later-mark",
              role: "img",
              "aria-label": text.aria,
              "data-ss-later-mark": "",
              "data-ss-hover": style === "hover" ? "1" : void 0,
              tabIndex: -1,
              style: { marginTop: `${markOffset}px` },
              children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(IconClock, { size: 16 })
            }
          )
        }
      ),
      children
    ] });
  }
  function LaterRowMarker(props) {
    const settings = useSchedulerSettings(options.scope);
    const data = props.node?.data ?? {};
    const marker = readLaterMarker(data.source);
    const style = settings.bubbleMarker;
    const markerStyle = style === "off" ? void 0 : style;
    const active = options.isActive === void 0 ? true : options.isActive();
    const decorated = active && marker !== void 0 && markerStyle !== void 0;
    const row = renderOriginal(props);
    if (!decorated || marker === void 0 || markerStyle === void 0 || !(0, import_react12.isValidElement)(row)) return row;
    const rowElement = row;
    const baseRenderFactory = rowElement.props.renderFactorySlot;
    if (typeof baseRenderFactory !== "function") return row;
    const renderFactory = baseRenderFactory;
    const wrapFactory = (name2, input, opts) => {
      const out = renderFactory(name2, input, opts);
      if (name2 !== USER_CONTENT_FACTORY) return out;
      return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(MarkerCover, { marker, style: markerStyle, time: data.time, content: data.content, children: out });
    };
    return (0, import_react12.cloneElement)(rowElement, { renderFactorySlot: wrapFactory });
  }
  return LaterRowMarker;
}

// src/client/entry-overlay.ts
function installEntryOverlay(options) {
  const { slots } = options;
  const priority = options.priority ?? 0;
  const records = /* @__PURE__ */ new Map();
  let unsubscribe;
  let disposed = false;
  let syncing = false;
  const readEntries = () => {
    if (typeof slots.entries !== "function") return [];
    try {
      return slots.entries(options.slot) ?? [];
    } catch {
      return [];
    }
  };
  const refresh = () => {
    if (typeof slots.register !== "function") return;
    try {
      const dispose = slots.register({ name: options.slot, key: options.refreshKey }, () => null);
      if (typeof dispose === "function") dispose();
    } catch {
    }
  };
  const release = (record, restore) => {
    record.active.value = false;
    records.delete(record.entry);
    if (!restore) return;
    try {
      if (record.entry.component === record.replacement) {
        record.entry.component = record.original;
      }
    } catch {
    }
  };
  const sync = () => {
    if (disposed || syncing) return;
    syncing = true;
    try {
      const entries = readEntries();
      for (const [entry, record] of [...records]) {
        if (!entries.includes(entry)) release(record, false);
      }
      let changed = false;
      for (const key of options.keys) {
        const entry = entries.find(
          (candidate) => candidate.options?.key === key && (candidate.options?.priority ?? 0) === priority
        );
        if (entry === void 0 || records.has(entry)) continue;
        const active = { value: true };
        let replacement;
        try {
          replacement = options.createReplacement(entry.component, () => active.value);
        } catch {
          replacement = void 0;
        }
        if (replacement === void 0) continue;
        const original = entry.component;
        try {
          entry.component = replacement;
        } catch {
          continue;
        }
        records.set(entry, { entry, original, replacement, active });
        changed = true;
      }
      if (changed) refresh();
    } finally {
      syncing = false;
    }
  };
  if (typeof slots.subscribe === "function") {
    try {
      unsubscribe = slots.subscribe(options.slot, () => {
        sync();
      });
    } catch {
      unsubscribe = void 0;
    }
  }
  return {
    sync,
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        unsubscribe?.();
      } catch {
      }
      unsubscribe = void 0;
      let changed = false;
      for (const record of [...records.values()]) {
        release(record, true);
        changed = true;
      }
      if (changed) refresh();
    }
  };
}

// src/client/marker-controller.ts
var NODE_SLOT = "conversation.chat.node";
var CONTENT_PROBE_SLOT = "conversation.chat.user.images";
var OFFICIAL_PRIORITY = 0;
var NODE_KEYS = ["user", "steering"];
var REFRESH_KEY = "dsh-later:marker-refresh";
var warned = false;
function warnOnce(message) {
  if (warned) return;
  warned = true;
  try {
    console.warn(`dsh-later: 气泡标记未挂载：${message}`);
  } catch {
  }
}
function canOverlay(slots) {
  return typeof slots.entries === "function" && typeof slots.subscribe === "function";
}
function mountBubbleMarker(host) {
  let nodeReady = false;
  let contentReady = false;
  let overlay;
  let disposed = false;
  const createOverlay = () => installEntryOverlay({
    slots: host.slots,
    slot: NODE_SLOT,
    keys: NODE_KEYS,
    priority: OFFICIAL_PRIORITY,
    refreshKey: REFRESH_KEY,
    createReplacement: (original, isActive) => createLaterRowMarker(original, {
      scope: host.scope,
      ...host.locale === void 0 ? {} : { locale: host.locale },
      isActive
    })
  });
  const sync = () => {
    if (disposed) return;
    const snapshot = host.scope.getSnapshot();
    if (snapshot.status !== "ready") {
      overlay?.dispose();
      overlay = void 0;
      return;
    }
    const spec = host.slots.spec?.(NODE_SLOT);
    const plan = planBubbleMarker({
      style: resolveBubbleMarker(snapshot),
      nodeReady,
      contentReady,
      registered: overlay !== void 0,
      ...spec === void 0 ? {} : { nodeSlotKind: spec.kind }
    });
    if (plan === "register") {
      if (!canOverlay(host.slots)) {
        warnOnce("宿主插槽服务不提供 entries/subscribe，无法以非破坏方式叠加标记");
        return;
      }
      try {
        overlay = createOverlay();
        overlay.sync();
      } catch (error) {
        overlay?.dispose();
        overlay = void 0;
        warnOnce(error instanceof Error ? error.message : String(error));
      }
    } else if (plan === "off") {
      overlay?.dispose();
      overlay = void 0;
    }
  };
  const offContent = host.slots.inject(CONTENT_PROBE_SLOT, () => {
    contentReady = true;
    sync();
    return () => {
      contentReady = false;
      overlay?.dispose();
      overlay = void 0;
    };
  });
  const offNode = host.slots.inject(NODE_SLOT, () => {
    nodeReady = true;
    sync();
    return () => {
      nodeReady = false;
      overlay?.dispose();
      overlay = void 0;
    };
  });
  const offScope = host.scope.subscribe(() => {
    sync();
  });
  sync();
  return () => {
    disposed = true;
    for (const stop of [offScope, offNode, offContent]) {
      if (typeof stop === "function") stop();
    }
    overlay?.dispose();
    overlay = void 0;
  };
}

// src/client/components/ReminderRowView.tsx
var import_react13 = require("react");

// src/client/reminder-row-text.ts
var TIME_PREFIX = /^(\d{1,2}:\d{2})\s*(?:·\s*)?/;
function splitReminderSummary(summary) {
  const raw = typeof summary === "string" ? summary.trim() : "";
  if (raw === "") return { body: "" };
  const match = TIME_PREFIX.exec(raw);
  if (match === null) return { body: raw };
  const time = match[1];
  const body = raw.slice(match[0].length).trim();
  return time === void 0 ? { body } : { time, body };
}
function reminderRowLabel(title, body) {
  const trimmed = body.trim();
  return trimmed === "" ? title : `${title} · ${trimmed}`;
}

// src/client/components/ReminderRowView.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
function isoInstant(time) {
  if (typeof time !== "number" || !Number.isFinite(time)) return void 0;
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? void 0 : date.toISOString();
}
function ReminderRow({ source, instant, tr }) {
  const [open, setOpen] = (0, import_react13.useState)(false);
  const bodyId = (0, import_react13.useId)();
  const summary = typeof source["summary"] === "string" ? source["summary"].trim() : "";
  const marker = readLaterReminderMarker(source);
  const { time, body } = splitReminderSummary(summary);
  const label = reminderRowLabel(tr("reminderRowTitle"), body);
  const fullText = marker?.prompt ?? body;
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("section", { className: "ss-later-reminder", "data-ss-later-reminder": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
      "button",
      {
        type: "button",
        className: "ss-later-reminder-header",
        "aria-expanded": open,
        "aria-controls": bodyId,
        onClick: () => setOpen((current) => !current),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "ss-later-reminder-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(IconClock, { size: 14 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "ss-later-reminder-text", children: label }),
          time === void 0 ? void 0 : /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("time", { className: "ss-later-reminder-time", dateTime: isoInstant(instant), children: time }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            IconChevronDown,
            {
              size: 12,
              className: open ? "ss-later-reminder-chevron ss-later-reminder-chevronOpen" : "ss-later-reminder-chevron"
            }
          )
        ]
      }
    ),
    open && fullText.trim() !== "" ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { id: bodyId, className: "ss-later-reminder-body", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "ss-later-reminder-content", children: fullText }) }) : null
  ] });
}
function createReminderTriggerRow(original, locale) {
  if (original === null || typeof original !== "function" && typeof original !== "object") {
    return void 0;
  }
  const Official = original;
  function LaterReminderTriggerRow(props) {
    const { tr } = useSchedT(locale);
    const data = props.node?.data;
    const source = data?.source;
    if (readLaterReminderMarker(source) !== void 0) {
      return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
        ReminderRow,
        {
          source,
          instant: data?.time,
          tr
        }
      );
    }
    return (0, import_react13.createElement)(Official, props);
  }
  return LaterReminderTriggerRow;
}

// src/client/reminder-row-controller.ts
var NODE_SLOT2 = "conversation.chat.node";
var TRIGGER_KEYS = ["turn-trigger", "context"];
var OFFICIAL_PRIORITY2 = 0;
var REFRESH_KEY2 = "dsh-later:reminder-refresh";
function mountReminderRow(host) {
  const overlay = installEntryOverlay({
    slots: host.slots,
    slot: NODE_SLOT2,
    keys: TRIGGER_KEYS,
    priority: OFFICIAL_PRIORITY2,
    refreshKey: REFRESH_KEY2,
    createReplacement: (original) => createReminderTriggerRow(original, host.locale)
  });
  overlay.sync();
  return () => {
    overlay.dispose();
  };
}

// src/client/schedule-summary-store.ts
var SUMMARY_STATE_TICK_MS = 3e4;
var SUMMARY_REFRESH_INTERVAL_MS = 6e4;
function documentOf() {
  const doc = globalThis.document;
  return typeof doc === "object" && doc !== null ? doc : void 0;
}
function createScheduleSummaryStore(sessions, options = {}) {
  const now = options.now ?? Date.now;
  const stateTickMs = options.stateTickMs ?? SUMMARY_STATE_TICK_MS;
  const refreshIntervalMs = options.refreshIntervalMs ?? SUMMARY_REFRESH_INTERVAL_MS;
  const autoRefresh = options.autoRefresh ?? true;
  const canRefresh = options.canRefresh ?? (() => {
    const doc2 = documentOf();
    return doc2?.visibilityState === void 0 || doc2.visibilityState === "visible";
  });
  const listeners = /* @__PURE__ */ new Set();
  let snapshot = /* @__PURE__ */ new Map();
  let disposed = false;
  const notify = () => {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
      }
    }
  };
  const reload = () => {
    if (disposed) return;
    const next = buildScheduleSummary(sessions.list.getSnapshot(), now());
    if (sameScheduleSummary(snapshot, next)) return;
    snapshot = next;
    notify();
  };
  const unsubscribeList = sessions.list.subscribe(reload);
  const stateTick = setInterval(reload, stateTickMs);
  let refreshTick;
  let onVisible;
  const doc = documentOf();
  const target = globalThis;
  const refreshNow = () => {
    if (disposed || !canRefresh()) return;
    try {
      void sessions.refresh().catch(() => void 0);
    } catch {
    }
  };
  if (autoRefresh) {
    onVisible = () => {
      if (!disposed && canRefresh()) {
        refreshNow();
        reload();
      }
    };
    refreshTick = setInterval(() => {
      if (canRefresh()) refreshNow();
    }, refreshIntervalMs);
    doc?.addEventListener?.("visibilitychange", onVisible);
    target.addEventListener?.("online", onVisible);
    refreshNow();
  }
  reload();
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearInterval(stateTick);
    if (refreshTick !== void 0) clearInterval(refreshTick);
    if (onVisible !== void 0) {
      doc?.removeEventListener?.("visibilitychange", onVisible);
      target.removeEventListener?.("online", onVisible);
    }
    unsubscribeList();
    listeners.clear();
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reload,
    dispose
  };
}
var activeStore;
var registryListeners = /* @__PURE__ */ new Set();
function setActiveScheduleSummaryStore(store) {
  if (activeStore === store) return;
  activeStore = store;
  for (const listener of [...registryListeners]) {
    try {
      listener();
    } catch {
    }
  }
}
function getScheduleSummaryStore() {
  return activeStore;
}
function subscribeScheduleSummaryStore(listener) {
  registryListeners.add(listener);
  return () => {
    registryListeners.delete(listener);
  };
}

// src/client/useScheduleSummary.ts
var import_react14 = require("react");
var EMPTY_SUMMARY = /* @__PURE__ */ new Map();
var noopSubscribe2 = () => () => void 0;
var emptySnapshot = () => EMPTY_SUMMARY;
var missingSnapshot = () => void 0;
function useScheduleSummary(store) {
  const registered = (0, import_react14.useSyncExternalStore)(subscribeScheduleSummaryStore, getScheduleSummaryStore, missingSnapshot);
  const target = store ?? registered;
  const subscribe = (0, import_react14.useMemo)(
    () => target === void 0 ? noopSubscribe2 : (listener) => target.subscribe(listener),
    [target]
  );
  const getSnapshot = (0, import_react14.useMemo)(
    () => target === void 0 ? emptySnapshot : () => target.getSnapshot(),
    [target]
  );
  return (0, import_react14.useSyncExternalStore)(subscribe, getSnapshot, emptySnapshot);
}

// src/client/index.tsx
var inject = ["slots", "sessions", "conversation", "locale"];
var NS = "settings.plugins.later";
var SETTINGS_NS = "dsh-later";
var ENTRY_ID = "later";
var SHOW_SETTINGS_KEY = "dsh-later:show-settings-section";
function apply(ctx) {
  const slots = ctx.get("slots");
  const sessions = ctx.get("sessions");
  const locale = ctx.get("locale");
  if (slots === void 0 || sessions === void 0) return;
  ctx.effect(() => injectStyles(), "dsh-later: styles");
  ctx.effect(
    () => mountReminderRow({
      slots,
      ...locale === void 0 ? {} : { locale }
    }),
    "dsh-later: reminder row"
  );
  const bootVersionStyle = clockIconStyleForVersion(readBootReleaseVersion());
  let detectedVersion = bootVersionStyle ?? "classic";
  let clockIconScope;
  const readClockIconStyle = (scope) => {
    if (scope === void 0) return "auto";
    const snap = scope.getSnapshot();
    if (snap.status !== "ready") return "auto";
    const value = snap.value ?? {};
    const style = value["clockIconStyle"];
    return isClockIconStyle(style) ? style : "auto";
  };
  const currentClockIconStyle = () => {
    const style = readClockIconStyle(clockIconScope);
    return style === "auto" ? detectedVersion : style;
  };
  const readPresenceMode = (scope) => {
    if (scope === void 0) return "sidebar-and-hover";
    const snap = scope.getSnapshot();
    if (snap.status !== "ready") return "sidebar-and-hover";
    const value = snap.value ?? {};
    return value["presence"] === "off" ? "off" : "sidebar-and-hover";
  };
  let getShowInGroupBadge = () => true;
  const summary = createScheduleSummaryStore(sessions);
  setActiveScheduleSummaryStore(summary);
  ctx.effect(
    () => () => {
      if (getScheduleSummaryStore() === summary) setActiveScheduleSummaryStore(void 0);
      summary.dispose();
    },
    "dsh-later: schedule summary"
  );
  const presenceSettingsListeners = /* @__PURE__ */ new Set();
  const presenceSettings = {
    subscribe(listener) {
      presenceSettingsListeners.add(listener);
      return () => {
        presenceSettingsListeners.delete(listener);
      };
    }
  };
  const notifyPresenceSettings = () => {
    for (const listener of [...presenceSettingsListeners]) listener();
  };
  const dockSettingsUnavailable = { status: "unavailable" };
  const dockSettingsListeners = /* @__PURE__ */ new Set();
  const dockSettingsScope = {
    getSnapshot: () => clockIconScope === void 0 ? dockSettingsUnavailable : clockIconScope.getSnapshot(),
    subscribe(listener) {
      dockSettingsListeners.add(listener);
      return () => {
        dockSettingsListeners.delete(listener);
      };
    }
  };
  const notifyDockSettings = () => {
    for (const listener of [...dockSettingsListeners]) listener();
  };
  let disposePresence;
  const syncPresenceMount = () => {
    const wanted = readPresenceMode(clockIconScope) === "off" ? false : true;
    if (wanted && disposePresence === void 0) {
      disposePresence = mountSessionPresence({
        summary,
        ...locale === void 0 ? {} : { locale },
        // 现读而不是传真值：扫描随时可能被设置订阅 / DOM 变化 / 30s tick 触发，
        // 每次都要拿到那一刻的设置。
        getClockIconStyle: currentClockIconStyle,
        settings: presenceSettings
      });
      return;
    }
    if (!wanted && disposePresence !== void 0) {
      disposePresence();
      disposePresence = void 0;
    }
  };
  ctx.effect(
    () => {
      syncPresenceMount();
      return () => {
        disposePresence?.();
        disposePresence = void 0;
      };
    },
    "dsh-later: presence"
  );
  if (locale !== void 0) {
    const dicts = Object.fromEntries(LOCALE_IDS.map((id) => [id, mergedFor(id)]));
    ctx.effect(() => locale.register(NS, dicts), "dsh-later: locale");
  }
  const facetMount = mountLaterScheduleFacet({
    store: summary,
    scheduledWord: () => dictFor(locale?.getSnapshot().active).facetScheduled,
    enabled: () => getShowInGroupBadge()
  });
  ctx.effect(
    () => {
      facetMount.refresh();
      return () => facetMount.dispose();
    },
    "dsh-later: group status facet"
  );
  const attachBadgeVisibility = (scope) => {
    getShowInGroupBadge = () => isGroupBadgeVisible(scope.getSnapshot());
    ctx.effect(
      () => scope.subscribe(() => facetMount.refresh()),
      "dsh-later: facet visibility setting"
    );
    facetMount.refresh();
  };
  const attachClockIconStyle = (scope) => {
    ctx.effect(
      () => scope.subscribe(notifyPresenceSettings),
      "dsh-later: clock icon style setting"
    );
    notifyPresenceSettings();
  };
  const attachPresence = (scope) => {
    ctx.effect(
      () => scope.subscribe(syncPresenceMount),
      "dsh-later: presence mode setting"
    );
    syncPresenceMount();
  };
  const callCommand = async (sessionId, line) => {
    const actx = sessions.scope(sessionId);
    const face = actx === void 0 ? void 0 : sessions.sessionOf(actx);
    if (face === void 0) return { matched: false };
    try {
      const result = await face.command(line);
      return { matched: result?.ok === true && result.value?.matched === true };
    } catch {
      return { matched: false };
    }
  };
  const loadAttachmentUrl = (sessionId, ref) => {
    const face = ctx.get("uiConversation");
    if (typeof face?.imageUrl !== "function") {
      return Promise.reject(new Error("later-dock: uiConversation.imageUrl unavailable"));
    }
    return face.imageUrl(sessionId, {
      attachmentId: ref.attachment_id,
      ...ref.media_type !== void 0 ? { mediaType: ref.media_type } : {},
      ...ref.bytes !== void 0 ? { bytes: ref.bytes } : {},
      ...ref.width !== void 0 ? { width: ref.width } : {},
      ...ref.height !== void 0 ? { height: ref.height } : {}
    });
  };
  const peekAttachmentUrl = (sessionId, ref) => {
    const face = ctx.get("uiConversation");
    if (typeof face?.peekImageUrl !== "function") return void 0;
    return face.peekImageUrl(sessionId, {
      attachmentId: ref.attachment_id,
      ...ref.media_type !== void 0 ? { mediaType: ref.media_type } : {}
    });
  };
  const localMediaUrl = (path) => fileMediaUrlCompat(document.baseURI, path);
  ctx.slots.inject(
    "conversation.input.dock",
    () => ctx.slots.register(
      {
        name: "conversation.input.dock",
        id: "later-dock",
        order: 30,
        locale: NS,
        // `loadImage` 是**可选**注入：内部按 `ctx.get('uiConversation')` 取，取不到
        // 时组件自动降级（见 loadAttachmentUrl 的注释）。它不构成激活依赖，所以 dock
        // 仍在顶层无条件注册——**不要**因此把 `uiConversation` 加进模块级 inject。
        // `localMediaUrl` 不依赖任何服务（纯字符串换算 + document.baseURI），因此
        // 待发附件的缩略图在「宿主没有 uiConversation face」这种旧组合下也能出图。
        inject: () => ({
          callCommand,
          loadImage: loadAttachmentUrl,
          peekImage: peekAttachmentUrl,
          schedulerScope: dockSettingsScope,
          localMediaUrl
        })
      },
      ScheduleDock
    )
  );
  let composerSlot;
  let disposeComposer;
  const wantedComposerSlot = () => BUTTON_PLACEMENT_SLOTS[resolveButtonPlacement(clockIconScope?.getSnapshot() ?? { status: "unavailable" })];
  const syncComposerMount = (scope) => {
    const wanted = wantedComposerSlot();
    if (wanted === composerSlot) return;
    disposeComposer?.();
    disposeComposer = void 0;
    composerSlot = wanted;
    const dispose = ctx.slots.inject(
      wanted,
      () => ctx.slots.register(
        {
          name: wanted,
          id: "later",
          order: 50,
          inject: () => ({ callCommand, locale, schedulerScope: scope })
        },
        SchedButton
      )
    );
    disposeComposer = typeof dispose === "function" ? dispose : void 0;
  };
  const attachComposerPlacement = (scope) => {
    ctx.effect(
      () => scope.subscribe(() => syncComposerMount(scope)),
      "dsh-later: button placement setting"
    );
    syncComposerMount(scope);
  };
  let markerMounted = false;
  const mountMarker = (scope) => {
    if (markerMounted) return;
    markerMounted = true;
    ctx.effect(
      () => mountBubbleMarker({
        slots,
        scope,
        ...locale === void 0 ? {} : { locale }
      }),
      "dsh-later: bubble marker"
    );
  };
  const cardT = locale === void 0 ? void 0 : locale.bind(NS);
  const cardDeclaration = (slot, scope, surface = "detail") => ({
    name: slot,
    id: SETTINGS_NS,
    order: 30,
    key: SETTINGS_NS,
    locale: NS,
    // 导航条目名走字典（8 门），不用就地折叠的中英两门。
    // 形状（`label: () => …` 这个 thunk）本来就是对的：官方
    // dsh-client-ui-settings-general 的 README 说 nav label "may be locale-following
    // thunks, resolved through resolveSlotLabel and re-rendered on the section ledger
    // bump or the locale revision"；错的是 thunk 体内只认 en/zh。
    // `cardT` 是 `locale.bind(NS)`，宿主那边的 translate 每次现读 active 再走回退链，
    // 所以切换语言后导航名会自己跟上，不需要刷新页面（issue #169 验收第 4 条）。
    // 旧宿主没有 locale 服务时 `cardT === undefined`，保留原有降级语义：中文。
    label: () => cardT === void 0 ? settingsDicts.zh.title : cardT("title"),
    inject: () => ({ scope, t: cardT, surface, autoClockIconStyle: detectedVersion })
  });
  const mountSettingsRail = (scope) => {
    clockIconScope = scope;
    ctx.effect(
      () => scope.subscribe(notifyDockSettings),
      "dsh-later: dock bar style setting"
    );
    notifyDockSettings();
    attachClockIconStyle(scope);
    attachBadgeVisibility(scope);
    attachPresence(scope);
    attachComposerPlacement(scope);
    mountMarker(scope);
  };
  const registerSettingsSection = (scope) => {
    if (cardT === void 0) return;
    const showSettingsSection = typeof localStorage !== "undefined" && localStorage.getItem(SHOW_SETTINGS_KEY) === "true";
    if (!showSettingsSection) return;
    const disposeSection = ctx.slots.inject(
      "settings.section",
      () => ctx.slots.register(cardDeclaration("settings.section", scope, "settings"), SchedulerSettingsCard)
    );
    if (typeof disposeSection === "function") ctx.effect(() => disposeSection, "dsh-later: settings section");
  };
  ctx.inject(["settingsScope"], () => {
    const binder = ctx.get("settingsScope");
    if (binder === void 0) return;
    detectedVersion = bootVersionStyle ?? "classic";
    const scope = binder.bind({ namespace: SETTINGS_NS });
    mountSettingsRail(scope);
    registerSettingsSection(scope);
  });
  ctx.inject(["configForms"], () => {
    const forms = ctx.get("configForms");
    if (forms === void 0 || typeof forms.get !== "function" || typeof forms.whileServed !== "function") return;
    detectedVersion = bootVersionStyle ?? "modern";
    const scope = forms.get(ENTRY_ID);
    mountSettingsRail(scope);
    if (cardT === void 0) return;
    ctx.effect(
      () => forms.whileServed(
        [ENTRY_ID],
        () => ctx.slots.inject(
          "plugins.bundle.config",
          () => ctx.slots.register(cardDeclaration("plugins.bundle.config", scope, "detail"), SchedulerSettingsCard)
        )
      ),
      "dsh-later: plugins-page card"
    );
    registerSettingsSection(scope);
  });
}

		return module.exports;
	}
});
