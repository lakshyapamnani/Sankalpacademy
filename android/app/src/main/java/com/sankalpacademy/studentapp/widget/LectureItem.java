package com.sankalpacademy.studentapp.widget;

import java.util.Locale;

public class LectureItem {
    private final String day;
    private final String startTime;
    private final String endTime;
    private final String subjectName;
    private final String teacherName;
    private final String roomName;

    public LectureItem(String day, String startTime, String endTime, String subjectName, String teacherName, String roomName) {
        this.day = day != null ? day : "";
        this.startTime = startTime != null ? startTime : "";
        this.endTime = endTime != null ? endTime : "";
        this.subjectName = (subjectName != null && !subjectName.trim().isEmpty()) ? subjectName.trim() : "Class Lecture";
        this.teacherName = (teacherName != null && !teacherName.trim().isEmpty()) ? teacherName.trim() : "Faculty";
        this.roomName = (roomName != null && !roomName.trim().isEmpty()) ? roomName.trim() : "Room 1";
    }

    public String getDay() {
        return day;
    }

    public String getStartTime() {
        return startTime;
    }

    public String getEndTime() {
        return endTime;
    }

    public String getSubjectName() {
        return subjectName;
    }

    public String getTeacherName() {
        return teacherName;
    }

    public String getRoomName() {
        return roomName;
    }

    public int getStartMinutes() {
        return parseMinutes(startTime);
    }

    public int getEndMinutes() {
        return parseMinutes(endTime);
    }

    private int parseMinutes(String timeStr) {
        if (timeStr == null || !timeStr.contains(":")) return 0;
        try {
            String[] parts = timeStr.trim().split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return 0;
        }
    }

    public String getFormattedTimeRange() {
        return format12h(startTime) + " - " + format12h(endTime);
    }

    private String format12h(String timeStr) {
        if (timeStr == null || !timeStr.contains(":")) return timeStr != null ? timeStr : "";
        try {
            String[] parts = timeStr.trim().split(":");
            int hour = Integer.parseInt(parts[0]);
            int min = Integer.parseInt(parts[1]);
            String ampm = hour >= 12 ? "PM" : "AM";
            int h12 = hour % 12;
            if (h12 == 0) h12 = 12;
            return String.format(Locale.getDefault(), "%02d:%02d %s", h12, min, ampm);
        } catch (Exception e) {
            return timeStr;
        }
    }
}
