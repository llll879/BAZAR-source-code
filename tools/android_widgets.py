# -*- coding: utf-8 -*-
"""Виджеты «Моя пара» на рабочий стол Android. Вызывается из android_patch.py."""
import os

K = {  # класс: (название в списке виджетов, layout, ширина dp, высота dp, клетки)
    "PairWidget": ("BAZAR: пара", "w_pair", 250, 110, (4, 2)),
    "DaysWidget": ("BAZAR: дни вместе", "w_days", 110, 110, (2, 2)),
    "DrawWidget": ("BAZAR: рисунок", "w_draw", 110, 110, (2, 2)),
}

JAVA = r"""package %PKG%;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.BatteryManager;
import android.os.Build;
import android.util.Base64;
import android.widget.RemoteViews;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.TimeZone;
import org.json.JSONObject;

/** Общая логика виджетов: берёт адрес и токен из ExgNative.setAuth, спрашивает сервер и рисует. */
public class Widgets extends AppWidgetProvider {
    static final String MISS = "%PKG%.WIDGET_MISS";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        draw(c);
        sync(c, false, goAsync());
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (MISS.equals(i.getAction())) sync(c, true, goAsync());
        else super.onReceive(c, i);
    }

    static void refresh(Context c) {
        Context a = c.getApplicationContext();
        draw(a);
        if (count(a) > 0) sync(a, false, null);
    }

    private static int count(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int n = 0;
        for (Class<?> k : new Class<?>[]{PairWidget.class, DaysWidget.class, DrawWidget.class})
            n += m.getAppWidgetIds(new ComponentName(c, k)).length;
        return n;
    }

    private static void sync(final Context c, final boolean miss, final BroadcastReceiver.PendingResult done) {
        new Thread(new Runnable() {
            public void run() {
                try {
                    String base = Push.sp(c).getString("base", ""), tok = Push.sp(c).getString("token", "");
                    if (base.isEmpty() || tok.isEmpty()) return;
                    JSONObject body = new JSONObject();
                    if (!miss) {
                        // заодно отдаём партнёру свой заряд и часовой пояс
                        body.put("tz", TimeZone.getDefault().getOffset(System.currentTimeMillis()) / 60000);
                        Intent b = c.getApplicationContext().registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                        if (b != null) {
                            int lv = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), max = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                            if (lv >= 0 && max > 0) {
                                body.put("battery", lv * 100 / max);
                                body.put("charging", b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0);
                            }
                        }
                    }
                    HttpURLConnection h = (HttpURLConnection) new URL(base + "/forum/api/couple/" + (miss ? "miss" : "widget")).openConnection();
                    h.setRequestMethod("POST");
                    h.setConnectTimeout(4000);
                    h.setReadTimeout(4000);
                    h.setDoOutput(true);
                    h.setRequestProperty("Content-Type", "application/json");
                    h.setRequestProperty("Authorization", "Bearer " + tok);
                    OutputStream os = h.getOutputStream();
                    os.write(body.toString().getBytes("UTF-8"));
                    os.close();
                    int code = h.getResponseCode();
                    if (code == 200) {
                        InputStream in = h.getInputStream();
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                        in.close();
                        // если за это время вышли из аккаунта, старые данные не сохраняем
                        if (tok.equals(Push.sp(c).getString("token", "")))
                            Push.sp(c).edit().putString("widget", out.toString("UTF-8")).apply();
                    } else if (code == 404 || code == 401) {
                        Push.sp(c).edit().remove("widget").apply();
                    }
                    h.disconnect();
                    draw(c);
                } catch (Exception ignored) {
                } finally {
                    if (done != null) done.finish();
                }
            }
        }).start();
    }

    private static PendingIntent open(Context c) {
        Intent i = new Intent(c, MainActivity.class).putExtra("exg_href", "#/couple")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 7101, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String mood(String k) {
        switch (k) {
            case "sun": return "Солнечно";
            case "cloud": return "Задумчиво";
            case "rain": return "Грустно";
            case "storm": return "Злюсь";
            case "moon": return "Хочу спать";
            case "fire": return "Огонь";
            case "heart": return "Люблю";
            default: return "Настроение не выбрано";
        }
    }

    static synchronized void draw(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        JSONObject s = null;
        try {
            if (!Push.sp(c).getString("token", "").isEmpty()) s = new JSONObject(Push.sp(c).getString("widget", ""));
        } catch (Exception ignored) { }
        JSONObject p = s == null ? new JSONObject() : s.optJSONObject("partner");
        JSONObject head = s == null ? new JSONObject() : s.optJSONObject("head");
        if (p == null) p = new JSONObject();
        if (head == null) head = new JSONObject();
        String name = head.optString("name", "BAZAR");
        String days = head.has("days") ? String.valueOf(head.optInt("days")) : "—";

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_pair);
        v.setTextViewText(R.id.w_name, name);
        v.setTextViewText(R.id.w_days, head.has("days") ? "вместе, дней: " + days : "");
        v.setTextViewText(R.id.w_mood, s == null ? "Откройте приложение" : mood(p.optString("mood")));
        String note = p.optString("note");
        v.setTextViewText(R.id.w_note, note);
        String bat = p.isNull("battery") ? "" : "Заряд " + p.optInt("battery") + "%";
        v.setTextViewText(R.id.w_bat, bat);
        JSONObject miss = s == null ? null : s.optJSONObject("miss");
        v.setTextViewText(R.id.w_miss, "Скучаю" + (miss != null && miss.optInt("me") > 0 ? "  " + miss.optInt("me") : ""));
        v.setOnClickPendingIntent(R.id.w_root, open(c));
        Intent mi = new Intent(c, PairWidget.class).setAction(MISS);
        v.setOnClickPendingIntent(R.id.w_miss, s == null ? open(c)
                : PendingIntent.getBroadcast(c, 7102, mi, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        m.updateAppWidget(new ComponentName(c, PairWidget.class), v);

        v = new RemoteViews(c.getPackageName(), R.layout.w_days);
        v.setTextViewText(R.id.w_days, days);
        v.setTextViewText(R.id.w_name, head.has("name") ? "дней с " + name : "Моя пара");
        v.setOnClickPendingIntent(R.id.w_root, open(c));
        m.updateAppWidget(new ComponentName(c, DaysWidget.class), v);

        v = new RemoteViews(c.getPackageName(), R.layout.w_draw);
        Bitmap bm = null;
        try {
            String d = p.optString("doodle");
            if (d.startsWith("data:image/png;base64,")) {
                byte[] raw = Base64.decode(d.substring(22), Base64.DEFAULT);
                BitmapFactory.Options o = new BitmapFactory.Options();
                o.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
                // большие картинки не грузим: у RemoteViews есть лимит памяти
                if (o.outWidth <= 640 && o.outHeight <= 640) bm = BitmapFactory.decodeByteArray(raw, 0, raw.length);
            }
        } catch (Exception ignored) { }
        v.setImageViewBitmap(R.id.w_img, bm);
        v.setTextViewText(R.id.w_name, bm == null ? "Тут появится рисунок" : "Рисунок: " + name);
        v.setOnClickPendingIntent(R.id.w_root, open(c));
        m.updateAppWidget(new ComponentName(c, DrawWidget.class), v);
    }

    /** Системный диалог «добавить виджет» (Android 8+, если лаунчер умеет). */
    static boolean pin(Context c, String kind) {
        if (Build.VERSION.SDK_INT < 26) return false;
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (!m.isRequestPinAppWidgetSupported()) return false;
        Class<?> k = "draw".equals(kind) ? DrawWidget.class : "days".equals(kind) ? DaysWidget.class : PairWidget.class;
        return m.requestPinAppWidget(new ComponentName(c, k), null, null);
    }
}
"""


def text(i, size, color="#FFFFFF", extra=""):
    return (f'<TextView android:id="@+id/{i}" android:layout_width="wrap_content" android:layout_height="wrap_content" '
            f'android:textSize="{size}sp" android:textColor="{color}" android:maxLines="1" android:ellipsize="end" {extra}/>')


def box(inner, gravity):
    return ('<?xml version="1.0" encoding="utf-8"?>\n<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" '
            'android:id="@+id/w_root" android:layout_width="match_parent" android:layout_height="match_parent" '
            f'android:orientation="vertical" android:gravity="{gravity}" android:padding="12dp" android:background="@drawable/w_bg">\n{inner}\n</LinearLayout>\n')


BOLD = 'android:textStyle="bold"'
LAYOUTS = {
    "w_pair": box("\n".join([
        text("w_name", 17, extra=BOLD), text("w_days", 11, "#99FFFFFF"), text("w_mood", 14), text("w_note", 13, "#CCFFFFFF"),
        '<LinearLayout android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1" android:gravity="bottom">',
        '<TextView android:id="@+id/w_bat" android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:textSize="11sp" android:textColor="#99FFFFFF"/>',
        text("w_miss", 13, "#000000", BOLD + ' android:background="@drawable/w_btn" android:paddingLeft="18dp" android:paddingRight="18dp" android:paddingTop="7dp" android:paddingBottom="7dp"'),
        "</LinearLayout>"]), "top"),
    "w_days": box(text("w_days", 44, extra=BOLD) + "\n" + text("w_name", 12, "#99FFFFFF"), "center"),
    "w_draw": box('<ImageView android:id="@+id/w_img" android:layout_width="match_parent" android:layout_height="0dp" '
                  'android:layout_weight="1" android:scaleType="fitCenter" android:contentDescription="@null"/>\n' + text("w_name", 11, "#99FFFFFF"), "center"),
}
SHAPE = '<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android">{}</shape>\n'
DRAWABLES = {
    "w_bg": SHAPE.format('<gradient android:angle="315" android:startColor="#F5303036" android:centerColor="#F50B0B0E" android:endColor="#F51C1C21"/>'
                         '<corners android:radius="26dp"/><stroke android:width="1dp" android:color="#55FFFFFF"/>'),
    "w_btn": SHAPE.format('<solid android:color="#FFFFFF"/><corners android:radius="20dp"/>'),
}


def put(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)


def install(main, jdir, pkg):
    put(os.path.join(jdir, "Widgets.java"), JAVA.replace("%PKG%", pkg))
    res = os.path.join(main, "res")
    for n, x in LAYOUTS.items():
        put(os.path.join(res, "layout", n + ".xml"), x)
    for n, x in DRAWABLES.items():
        put(os.path.join(res, "drawable", n + ".xml"), x)
    receivers = ""
    for cls, (label, layout, w, h, cells) in K.items():
        put(os.path.join(jdir, cls + ".java"), f"package {pkg};\n\npublic class {cls} extends Widgets {{ }}\n")
        info = "w_info_" + layout[2:]
        put(os.path.join(res, "xml", info + ".xml"),
            '<?xml version="1.0" encoding="utf-8"?>\n<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android" '
            f'android:minWidth="{w}dp" android:minHeight="{h}dp" android:targetCellWidth="{cells[0]}" android:targetCellHeight="{cells[1]}" '
            f'android:updatePeriodMillis="1800000" android:initialLayout="@layout/{layout}" android:previewLayout="@layout/{layout}" '
            'android:resizeMode="horizontal|vertical" android:widgetCategory="home_screen"/>\n')
        receivers += (f'    <receiver android:name=".{cls}" android:label="{label}" android:exported="false">\n'
                      '        <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>\n'
                      f'        <meta-data android:name="android.appwidget.provider" android:resource="@xml/{info}" />\n    </receiver>\n')
    mf = os.path.join(main, "AndroidManifest.xml")
    with open(mf, encoding="utf-8") as f:
        m = f.read()
    if ".PairWidget" not in m:
        put(mf, m.replace("</application>", receivers + "    </application>", 1))
    print("Widgets:", ", ".join(K))
