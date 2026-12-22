package com.sankalpacademy.studentapp.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

import com.sankalpacademy.studentapp.MainActivity;
import com.sankalpacademy.studentapp.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;

public class TimetableWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "SankalpTimetableWidgetPrefs";
    public static final String KEY_BATCH_NAME = "batch_name";
    public static final String KEY_STUDENT_NAME = "student_name";
    public static final String KEY_LECTURES_JSON = "lectures_json";
    public static final String KEY_LAST_UPDATED = "last_updated";

    public static final String ACTION_REFRESH = "com.sankalpacademy.studentapp.ACTION_REFRESH_WIDGET";
    public static final String ACTION_OPEN_TIMETABLE = "com.sankalpacademy.studentapp.ACTION_OPEN_TIMETABLE";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
        super.onUpdate(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_REFRESH.equals(action) ||
            Intent.ACTION_DATE_CHANGED.equals(action) ||
            Intent.ACTION_TIME_CHANGED.equals(action) ||
            Intent.ACTION_TIMEZONE_CHANGED.equals(action) ||
            Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            updateAllWidgets(context);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        try {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_timetable);
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

            String batchName = prefs.getString(KEY_BATCH_NAME, "");
            String studentName = prefs.getString(KEY_STUDENT_NAME, "");
            String lecturesJson = prefs.getString(KEY_LECTURES_JSON, "[]");

            // Format Today's Header
            Calendar cal = Calendar.getInstance();
            SimpleDateFormat dayDateFmt = new SimpleDateFormat("EEEE, d MMM", Locale.getDefault());
            String dayDateStr = dayDateFmt.format(cal.getTime());
            views.setTextViewText(R.id.widget_day_title, dayDateStr);

            // Subtitle (Batch / Student)
            StringBuilder subTitle = new StringBuilder("Sankalp Academy");
            if (!batchName.isEmpty()) {
                subTitle.append(" • ").append(batchName);
            }
            if (!studentName.isEmpty()) {
                subTitle.append(" (").append(studentName).append(")");
            }
            views.setTextViewText(R.id.widget_batch_subtitle, subTitle.toString());

            // Count today's classes to customize empty view
            String[] dayNames = {"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"};
            String todayDay = dayNames[cal.get(Calendar.DAY_OF_WEEK) - 1];
            views.setTextViewText(R.id.widget_empty_text, "No classes scheduled for today (" + todayDay + ")");
            views.setTextViewText(R.id.widget_empty_subtext, "Tap to open Sankalp Academy timetable");

            // Set up the RemoteViewsService Intent for the ListView
            Intent serviceIntent = new Intent(context, TimetableWidgetService.class);
            serviceIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            serviceIntent.setData(Uri.fromParts("content", String.valueOf(appWidgetId), null));
            views.setRemoteAdapter(R.id.widget_list_view, serviceIntent);
            views.setEmptyView(R.id.widget_list_view, R.id.widget_empty_view);

            // PendingIntent to launch app on header or empty view click
            Intent launchIntent = new Intent(context, MainActivity.class);
            launchIntent.setAction(ACTION_OPEN_TIMETABLE);
            launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pendingLaunch = PendingIntent.getActivity(
                    context,
                    0,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.widget_header, pendingLaunch);
            views.setOnClickPendingIntent(R.id.widget_empty_view, pendingLaunch);

            // PendingIntent for refresh button
            Intent refreshIntent = new Intent(context, TimetableWidgetProvider.class);
            refreshIntent.setAction(ACTION_REFRESH);
            PendingIntent pendingRefresh = PendingIntent.getBroadcast(
                    context,
                    appWidgetId,
                    refreshIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.widget_refresh_btn, pendingRefresh);

            // Template PendingIntent for list items
            views.setPendingIntentTemplate(R.id.widget_list_view, pendingLaunch);

            appWidgetManager.updateAppWidget(appWidgetId, views);
            appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetId, R.id.widget_list_view);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    public static void updateAllWidgets(Context context) {
        try {
            AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
            ComponentName componentName = new ComponentName(context, TimetableWidgetProvider.class);
            int[] appWidgetIds = appWidgetManager.getAppWidgetIds(componentName);
            if (appWidgetIds != null && appWidgetIds.length > 0) {
                for (int appWidgetId : appWidgetIds) {
                    updateAppWidget(context, appWidgetManager, appWidgetId);
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}
