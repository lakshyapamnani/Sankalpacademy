package com.sankalpacademy.studentapp.widget;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import androidx.core.content.ContextCompat;

import com.sankalpacademy.studentapp.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

public class TimetableWidgetService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new TimetableRemoteViewsFactory(this.getApplicationContext(), intent);
    }
}

class TimetableRemoteViewsFactory implements RemoteViewsService.RemoteViewsFactory {

    private final Context mContext;
    private final List<LectureItem> mLectures = new ArrayList<>();

    public TimetableRemoteViewsFactory(Context context, Intent intent) {
        this.mContext = context;
    }

    @Override
    public void onCreate() {
        loadLecturesForToday();
    }

    @Override
    public void onDataSetChanged() {
        loadLecturesForToday();
    }

    private void loadLecturesForToday() {
        mLectures.clear();
        try {
            SharedPreferences prefs = mContext.getSharedPreferences(TimetableWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE);
            String lecturesJson = prefs.getString(TimetableWidgetProvider.KEY_LECTURES_JSON, "[]");

            Calendar cal = Calendar.getInstance();
            String[] dayNames = {"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"};
            String todayDay = dayNames[cal.get(Calendar.DAY_OF_WEEK) - 1];

            JSONArray arr = new JSONArray(lecturesJson);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.getJSONObject(i);
                String day = obj.optString("day", "");
                if (todayDay.equalsIgnoreCase(day)) {
                    String startTime = obj.optString("startTime", "");
                    String endTime = obj.optString("endTime", "");
                    String subjectName = obj.optString("subjectName", "Class Lecture");
                    String teacherName = obj.optString("teacherName", "Faculty");
                    String roomName = obj.optString("roomName", "Room 1");

                    mLectures.add(new LectureItem(day, startTime, endTime, subjectName, teacherName, roomName));
                }
            }

            // Sort ascending by startTime
            Collections.sort(mLectures, new Comparator<LectureItem>() {
                @Override
                public int compare(LectureItem o1, LectureItem o2) {
                    return Integer.compare(o1.getStartMinutes(), o2.getStartMinutes());
                }
            });
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    public void onDestroy() {
        mLectures.clear();
    }

    @Override
    public int getCount() {
        return mLectures.size();
    }

    @Override
    public RemoteViews getViewAt(int position) {
        if (position < 0 || position >= mLectures.size()) {
            return null;
        }

        try {
            LectureItem item = mLectures.get(position);
            RemoteViews views = new RemoteViews(mContext.getPackageName(), R.layout.widget_timetable_item);

            views.setTextViewText(R.id.widget_item_time, "🕒 " + item.getFormattedTimeRange());
            views.setTextViewText(R.id.widget_item_subject, item.getSubjectName());
            views.setTextViewText(R.id.widget_item_details, "👨‍🏫 " + item.getTeacherName() + "  •  📍 " + item.getRoomName());

            // Determine current status: LIVE NOW, UPCOMING, or COMPLETED
            Calendar now = Calendar.getInstance();
            int currentMinutes = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
            int startMin = item.getStartMinutes();
            int endMin = item.getEndMinutes();

            if (currentMinutes >= startMin && currentMinutes < endMin) {
                views.setTextViewText(R.id.widget_item_status, "LIVE NOW");
                views.setInt(R.id.widget_item_status, "setBackgroundResource", R.drawable.widget_status_live_bg);
                views.setTextColor(R.id.widget_item_status, ContextCompat.getColor(mContext, R.color.widget_live_text));
            } else if (currentMinutes < startMin) {
                views.setTextViewText(R.id.widget_item_status, "UPCOMING");
                views.setInt(R.id.widget_item_status, "setBackgroundResource", R.drawable.widget_status_upcoming_bg);
                views.setTextColor(R.id.widget_item_status, ContextCompat.getColor(mContext, R.color.widget_upcoming_text));
            } else {
                views.setTextViewText(R.id.widget_item_status, "COMPLETED");
                views.setInt(R.id.widget_item_status, "setBackgroundResource", R.drawable.widget_status_done_bg);
                views.setTextColor(R.id.widget_item_status, ContextCompat.getColor(mContext, R.color.widget_done_text));
            }

            // FillInIntent for item click
            Intent fillInIntent = new Intent();
            fillInIntent.putExtra("subjectName", item.getSubjectName());
            fillInIntent.putExtra("startTime", item.getStartTime());
            views.setOnClickFillInIntent(R.id.widget_item_root, fillInIntent);

            return views;
        } catch (Exception e) {
            e.printStackTrace();
            return null;
        }
    }

    @Override
    public RemoteViews getLoadingView() {
        return null;
    }

    @Override
    public int getViewTypeCount() {
        return 1;
    }

    @Override
    public long getItemId(int position) {
        return position;
    }

    @Override
    public boolean hasStableIds() {
        return true;
    }
}
