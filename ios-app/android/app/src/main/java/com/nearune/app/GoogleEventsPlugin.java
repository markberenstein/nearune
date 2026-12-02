package com.nearune.app;

import android.os.Bundle;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.analytics.FirebaseAnalytics;

// Lets the Nearune web pages log an event to Google's Firebase Analytics
// (1.0.6), so Google Ads can aim for sign-ups and invites sent, the same way
// MetaEventsPlugin does for Meta. Event name and plain text parameters only,
// never a name, email or city.
@CapacitorPlugin(name = "GoogleEvents")
public class GoogleEventsPlugin extends Plugin {
    @PluginMethod
    public void logEvent(PluginCall call) {
        try {
            String name = call.getString("name", "");
            if (name == null || !name.matches("[A-Za-z][A-Za-z0-9_]{0,39}")) { call.resolve(); return; }
            Bundle params = new Bundle();
            JSObject p = call.getObject("params", new JSObject());
            if (p != null) {
                java.util.Iterator<String> keys = p.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    String v = p.optString(k, "");
                    if (k.matches("[A-Za-z][A-Za-z0-9_]{0,39}") && v.length() <= 100) params.putString(k, v);
                }
            }
            FirebaseAnalytics.getInstance(getContext()).logEvent(name, params);
        } catch (Exception e) {
            // Never let ad measurement get in the way of the app.
        }
        call.resolve();
    }
}
