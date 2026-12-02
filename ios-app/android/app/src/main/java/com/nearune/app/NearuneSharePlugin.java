package com.nearune.app;

import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// The Android side of NearuneShare (1.0.6). Android's web view has no share
// menu of its own, so the web pages ask this plugin to open the phone's share
// menu: a Nearune card picture for Instagram or Facebook stories, or a short
// text with a link. Android can't tell whether the person finished sharing, so
// "opened" is all it reports.
@CapacitorPlugin(name = "NearuneShare")
public class NearuneSharePlugin extends Plugin {
    @PluginMethod
    public void share(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.isEmpty()) { call.reject("nothing to share"); return; }
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text);
        getActivity().startActivity(Intent.createChooser(send, null));
        JSObject r = new JSObject();
        r.put("opened", true);
        call.resolve(r);
    }

    // Only pictures from nearune.ai; the card never includes anyone's answers.
    @PluginMethod
    public void shareImage(PluginCall call) {
        final String raw = call.getString("url", "");
        if (raw == null || !raw.startsWith("https://nearune.ai/")) { call.reject("bad url"); return; }
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(raw).openConnection();
                c.setConnectTimeout(10000);
                c.setReadTimeout(15000);
                File dir = new File(getContext().getCacheDir(), "share");
                dir.mkdirs();
                File out = new File(dir, "nearune.png");
                try (InputStream in = c.getInputStream(); FileOutputStream fo = new FileOutputStream(out)) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) fo.write(buf, 0, n);
                }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", out);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("image/png");
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().runOnUiThread(() -> {
                    getActivity().startActivity(Intent.createChooser(send, null));
                    JSObject r = new JSObject();
                    r.put("opened", true);
                    call.resolve(r);
                });
            } catch (Exception e) {
                call.reject("couldn't share");
            }
        }).start();
    }
}
