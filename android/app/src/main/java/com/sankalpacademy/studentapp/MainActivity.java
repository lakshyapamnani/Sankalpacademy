package com.sankalpacademy.studentapp;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;
import com.sankalpacademy.studentapp.widget.TimetableWidgetProvider;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleWidgetIntent(getIntent());
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                // Keep screen awake bridge for Pomodoro
                getBridge().getWebView().addJavascriptInterface(new Object() {
                    @JavascriptInterface
                    public void setKeepScreenOn(boolean keepOn) {
                        runOnUiThread(() -> {
                            if (keepOn) {
                                getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                            } else {
                                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                            }
                        });
                    }
                }, "AndroidKeepAwake");

                // Timetable Widget Sync bridge
                getBridge().getWebView().addJavascriptInterface(new Object() {
                    @JavascriptInterface
                    public void updateTimetableData(String batchName, String studentName, String lecturesJson) {
                        try {
                            SharedPreferences prefs = getSharedPreferences(TimetableWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE);
                            prefs.edit()
                                    .putString(TimetableWidgetProvider.KEY_BATCH_NAME, batchName != null ? batchName : "")
                                    .putString(TimetableWidgetProvider.KEY_STUDENT_NAME, studentName != null ? studentName : "")
                                    .putString(TimetableWidgetProvider.KEY_LECTURES_JSON, lecturesJson != null ? lecturesJson : "[]")
                                    .putLong(TimetableWidgetProvider.KEY_LAST_UPDATED, System.currentTimeMillis())
                                    .apply();

                            TimetableWidgetProvider.updateAllWidgets(MainActivity.this);
                        } catch (Exception e) {
                            e.printStackTrace();
                        }
                    }
                }, "AndroidTimetableWidget");
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWidgetIntent(intent);
    }

    private void handleWidgetIntent(Intent intent) {
        if (intent != null && TimetableWidgetProvider.ACTION_OPEN_TIMETABLE.equals(intent.getAction())) {
            runOnUiThread(() -> {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().postDelayed(() -> {
                        getBridge().getWebView().evaluateJavascript(
                                "window.dispatchEvent(new CustomEvent('open_timetable_tab'));",
                                null
                        );
                    }, 600);
                }
            });
        }
    }
}
