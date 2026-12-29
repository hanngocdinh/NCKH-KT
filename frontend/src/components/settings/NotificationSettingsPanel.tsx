import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import {
  useNotificationSettings,
  useDeliveries,
  usePingTelegram,
  useUpdateNotificationSettings,
} from "../../api/hooks";
import type { StoredAuth } from "../../api/types";

interface NotificationSettingsPanelProps {
  auth: StoredAuth | null;
}

const deliveryLabels: Record<string, string> = {
  sent: "Đã gửi", pending: "Chờ gửi", sending: "Đang gửi", failed: "Thất bại",
  retry: "Chờ thử lại", expired: "Hết hiệu lực", disabled: "Kênh chưa khả dụng",
  escalation: "Tăng mức", recovery: "Hạ mức", surge_update: "Nước dâng",
  sensor_overflow: "Chạm mức tràn", reminder: "Nhắc lại", test: "Gửi thử",
  device_offline: "Mất kết nối", device_recovery: "Đã kết nối lại",
  sensor_fault: "Lỗi cảm biến", sensor_recovery: "Cảm biến phục hồi",
};

const SOURCE_LABELS = {
  db: { text: "Đã lưu trên hệ thống", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  env: { text: "Cấu hình mặc định", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  none: { text: "Chưa cấu hình", cls: "border-obs-border bg-obs-elevated text-obs-secondary" },
} as const;

export function NotificationSettingsPanel({
  auth,
}: NotificationSettingsPanelProps) {
  const deliveries = useDeliveries(auth).data;
  const settingsQuery = useNotificationSettings(auth, true);
  const updateMutation = useUpdateNotificationSettings(auth);
  const pingMutation = usePingTelegram(auth);

  const [telegramEnabled, setTelegramEnabled] = useState(true);
  const [botToken, setBotToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [chatId, setChatId] = useState("");

  const [showEmailSection, setShowEmailSection] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUsername, setSmtpUsername] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [emailFrom, setEmailFrom] = useState("");
  const [emailTo, setEmailTo] = useState("");

  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const data = settingsQuery.data;

  useEffect(() => {
    if (!data) return;
    setTelegramEnabled(data.telegram.enabled);
    setChatId(data.telegram.chat_id ?? "");
    setBotToken("");

    setEmailEnabled(data.email.enabled);
    setSmtpHost(data.email.smtp_host ?? "");
    setSmtpPort(String(data.email.smtp_port ?? 587));
    setSmtpUsername(data.email.smtp_username ?? "");
    setSmtpPassword("");
    setEmailFrom(data.email.email_from ?? "");
    setEmailTo(data.email.email_to ?? "");
  }, [data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedPort = Number(smtpPort);
    try {
      await updateMutation.mutateAsync({
        telegram_enabled: telegramEnabled,
        telegram_bot_token: botToken.trim() || undefined,
        telegram_chat_id: chatId.trim(),
        ...(showEmailSection
          ? {
              email_enabled: emailEnabled,
              smtp_host: smtpHost.trim(),
              smtp_port:
                Number.isFinite(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
                  ? Math.round(parsedPort)
                  : 587,
              smtp_username: smtpUsername.trim(),
              smtp_password: smtpPassword || undefined,
              email_from: emailFrom.trim(),
              email_to: emailTo.trim(),
            }
          : {}),
      });
      setBotToken("");
      setSmtpPassword("");
      setFeedback({
        type: "ok",
        text: "Đã lưu cấu hình thông báo thành công. Hệ thống sẽ áp dụng ngay lập tức.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Không thể lưu cấu hình thông báo. Vui lòng kiểm tra lại phiên đăng nhập quản trị.",
      });
    }
  };

  const handleClearTelegramToken = async () => {
    setFeedback(null);
    try {
      await updateMutation.mutateAsync({
        telegram_enabled: telegramEnabled,
        clear_telegram_token: true,
        telegram_chat_id: chatId.trim(),
      });
      setBotToken("");
      setFeedback({
        type: "ok",
        text: "Đã xoá mã kết nối Telegram đã lưu.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể xoá token.",
      });
    }
  };

  const handlePingTelegram = async () => {
    setFeedback(null);
    try {
      const res = await pingMutation.mutateAsync({
        bot_token: botToken.trim() || undefined,
        chat_id: chatId.trim() || undefined,
      });
      setFeedback({
        type: "ok",
        text: res.detail || "Đã gửi tin nhắn kiểm tra Telegram thành công.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Kết nối Telegram thất bại. Kiểm tra lại Bot Token và Chat ID.",
      });
    }
  };

  const tgSource = SOURCE_LABELS[data?.telegram.source ?? "none"];

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obs-border pb-3">
        <div>
          <h3 className="text-sm font-bold text-obs-primary">
            Cấu hình thông báo cho người dân
          </h3>
          <p className="mt-0.5 text-xs text-obs-secondary">
            Quản lý kênh gửi cảnh báo tự động khi mực nước vượt ngưỡng
          </p>
        </div>
        <span
          className={`rounded-obs-sm border px-2 py-0.5 font-mono text-[10px] font-semibold ${tgSource.cls}`}
        >
          {tgSource.text}
        </span>
      </div>

      {deliveries && (
        <section className="space-y-2 text-xs text-obs-secondary">
          {!deliveries.worker && <p className="text-red-700">Đang tắt gửi tự động. Nút thử Telegram chỉ kiểm tra kết nối trực tiếp.</p>}
          {deliveries.telegram_only && <p>Hệ thống chỉ gửi cảnh báo qua Telegram.</p>}
          <details>
            <summary className="cursor-pointer font-semibold">Lịch sử gửi gần đây ({deliveries.items.length})</summary>
            {deliveries.items.map((item, i) => (
              <div key={i} className="border-b border-obs-border py-2">
                <strong>{item.device_id} · {deliveryLabels[item.event_type] ?? item.event_type}</strong>
                <div>{new Date(item.created_at).toLocaleString("vi-VN")} · {item.channel} · {deliveryLabels[item.status] ?? item.status} · {item.attempt_count} lần thử</div>
              </div>
            ))}
          </details>
        </section>
      )}
      {/* Telegram Primary Card */}
      <div className="space-y-3.5 rounded-obs-lg border border-obs-border bg-obs-bg p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-obs-primary">
              Kênh thông báo Telegram
            </div>
            <div className="text-[11px] text-obs-secondary">
              Tự động gửi tin nhắn khi mực nước hoặc xu hướng sắp tới chạm ngưỡng cảnh báo / tràn
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-obs-primary">
            <input
              type="checkbox"
              checked={telegramEnabled}
              onChange={(e) => setTelegramEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#0866FF]"
            />
            <span>Kích hoạt</span>
          </label>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tg-bot-token" className="obs-label">
              Mã kết nối Bot Telegram
            </label>
            {data?.telegram.token_configured && (
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-emerald-700">
                  Đã lưu: {data.telegram.token_masked}
                </span>
                {data.telegram.source === "db" && (
                  <button
                    type="button"
                    onClick={handleClearTelegramToken}
                    disabled={updateMutation.isPending}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Xoá
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="relative">
            <input
              id="tg-bot-token"
              type={showToken ? "text" : "password"}
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              placeholder={
                data?.telegram.token_configured
                  ? "Để trống nếu giữ nguyên token hiện tại..."
                  : "vd: 123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxx"
              }
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface pr-10 pl-3 font-mono text-xs text-obs-primary focus:border-obs-accent"
            />
            <button
              type="button"
              aria-label={showToken ? "Ẩn Bot Token" : "Hiện Bot Token"}
              onClick={() => setShowToken((v) => !v)}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-obs-secondary hover:text-obs-primary"
            >
              {showToken ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="tg-chat-id" className="obs-label block">
            Telegram Chat ID / Nhóm nhận cảnh báo
          </label>
          <input
            id="tg-chat-id"
            type="text"
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
            placeholder="vd: -1001234567890 hoặc ID tài khoản"
            className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 font-mono text-xs text-obs-primary focus:border-obs-accent"
          />
        </div>
      </div>

      {deliveries && !deliveries.telegram_only && (
      <div className="rounded-obs-lg border border-obs-border bg-obs-surface">
        <button
          type="button"
          onClick={() => setShowEmailSection((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-obs-primary hover:bg-obs-bg/60"
        >
          <span>Cấu hình gửi Email (tuỳ chọn)</span>
          {showEmailSection ? (
            <ChevronUp className="h-4 w-4 text-obs-secondary" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-obs-secondary" aria-hidden="true" />
          )}
        </button>

        {showEmailSection && (
          <div className="space-y-3 border-t border-obs-border p-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-obs-primary">
              <input
                type="checkbox"
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#0866FF]"
              />
              <span>Kích hoạt gửi Email</span>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="obs-label block">Máy chủ gửi thư</span>
                <input
                  type="text"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="vd: smtp.gmail.com"
                  className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs text-obs-primary"
                />
              </label>
              <label className="block space-y-1">
                <span className="obs-label block">Cổng kết nối</span>
                <input
                  type="number"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  placeholder="587"
                  className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs text-obs-primary"
                />
              </label>
              <label className="block space-y-1">
                <span className="obs-label block">Tài khoản gửi thư</span>
                <input
                  type="text"
                  value={smtpUsername}
                  onChange={(e) => setSmtpUsername(e.target.value)}
                  className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs text-obs-primary"
                />
              </label>
              <label className="block space-y-1">
                <span className="obs-label block">Mật khẩu ứng dụng</span>
                <input
                  type="password"
                  value={smtpPassword}
                  onChange={(e) => setSmtpPassword(e.target.value)}
                  placeholder={
                    data?.email.password_configured
                      ? "Đã lưu (để trống nếu giữ nguyên)"
                      : "Nhập mật khẩu ứng dụng..."
                  }
                  className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs text-obs-primary"
                />
              </label>
              <label className="block space-y-1">
                <span className="obs-label block">Email gửi</span>
                <input
                  type="email"
                  value={emailFrom}
                  onChange={(e) => setEmailFrom(e.target.value)}
                  className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs text-obs-primary"
                />
              </label>
              <label className="block space-y-1">
                <span className="obs-label block">Email nhận (cách nhau dấu phẩy)</span>
                <input
                  type="text"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  placeholder="nguoidan1@..., nguoidan2@..."
                  className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs text-obs-primary"
                />
              </label>
            </div>
          </div>
        )}
      </div>
      )}

      {feedback && (
        <p
          className={`rounded-obs-md border px-3 py-2 text-xs ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={handlePingTelegram}
          disabled={pingMutation.isPending}
          className="inline-flex h-9 items-center gap-1.5 rounded-obs-md border border-obs-border bg-obs-elevated px-3.5 text-xs font-medium text-obs-primary hover:border-obs-accent disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
          {pingMutation.isPending ? "Đang gửi thử..." : "Gửi tin thử nghiệm Telegram"}
        </button>

        <button
          type="submit"
          disabled={updateMutation.isPending}
          className="inline-flex h-9 items-center gap-2 rounded-obs-md bg-obs-accent px-4 text-xs font-semibold text-obs-on-accent hover:opacity-90 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          {updateMutation.isPending ? "Đang lưu..." : "Lưu cấu hình"}
        </button>
      </div>
    </form>
  );
}
