package com.charlesori.battlechess;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Runs in the background every few hours: if GitHub has a newer beta, shows a notification on the phone. */
public class UpdateCheckWorker extends Worker {
    public static final String REPO = "Charlesori/battle-chess";

    public UpdateCheckWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    /** Newest beta number with an APK on GitHub Releases, or -1. */
    public static int latestBeta() {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL("https://api.github.com/repos/" + REPO + "/releases?per_page=10").openConnection();
            c.setRequestProperty("Accept", "application/vnd.github+json");
            c.setConnectTimeout(15000); c.setReadTimeout(20000);
            if (c.getResponseCode() != 200) return -1;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream()))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
            Matcher m = Pattern.compile("\"tag_name\"\\s*:\\s*\"beta-(\\d+)\"").matcher(sb);
            int best = -1; while (m.find()) best = Math.max(best, Integer.parseInt(m.group(1)));
            return best;
        } catch (Exception e) { return -1; } finally { if (c != null) c.disconnect(); }
    }

    @NonNull @Override
    public Result doWork() {
        int latest = latestBeta();
        int mine = 0;
        try { mine = (int) androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(getApplicationContext().getPackageManager().getPackageInfo(getApplicationContext().getPackageName(), 0)); } catch (Exception e) { return Result.success(); }
        android.content.SharedPreferences sp = getApplicationContext().getSharedPreferences("updates", Context.MODE_PRIVATE);
        if (latest > mine && sp.getInt("notified", 0) < latest) {
            UpdateNotifier.show(getApplicationContext(), latest);
            sp.edit().putInt("notified", latest).apply();
        }
        return Result.success();
    }
}
