// Build-time data access for the static site. Everything here is read from the
// JSON files in /data, which the scraper (scraper/load.py) regenerates. No
// database and no network at request time — pages import these helpers and Next
// prerenders every route.
//
// Split by area; import from "@/lib/data" (this file), not the parts. Only
// what's listed here is the public API: a part's other exports are shared
// between parts. Client components import types only (`import type`), so the
// JSON never reaches a browser bundle.

// Re-exported so existing server-side imports keep working. Client components
// import these straight from "@/lib/athlete" / "@/lib/season" instead.
export { alumniLabel, isFormerAthlete } from "../athlete";
export { seasonYearOf } from "../season";

export type { Athlete, EventInfo, Performance, QualifyingStandard, BlogPost, CoachAssistant, Coach, NotableAlumnus, PickerAthlete, ProgressionPerformance, Season } from "./core";
export { athletes, events, performances, clubRecords, qualifyingStandards, blogPosts, coaches, notableAlumni, latestMarkDate, activeAthletes, getAthlete, toPicker, athletePickerList, adjacentActiveAthletes, progressionForAthlete, seasonName, currentSeason } from "./core";

export type { RosterEntry, BestCell, LeaderboardRow, LeaderboardEvent } from "./lists";
export { rosterEntries, eventLeaderboard, xcLeaderboard } from "./lists";

export { sortedPosts, getPost, sortedCoaches, sortedAlumni } from "./content";

export type { TopTenEntry, TopTenList, PendingTop10, SeasonRecord } from "./topTen";
export { topTen, teamRank, pendingTop10, seasonHighlights } from "./topTen";

export type { MeetResult, Meet } from "./meets";
export { parseMeetLink, allMeets, latestResultDate, meetBySlug, schedule, linkedSchedule, xcSchedule, linkedXcSchedule, fullSchedule, shiftDay } from "./meets";

export type { RelayResult, RelayBest } from "./relays";
export { relayList, relayResults, relaysForMeet, relaysForAthlete, relayBestsFor } from "./relays";

export type { LogRow, LogMeet, LogRelay, LogSeason, ResultsLog } from "./resultsLog";
export { resultsLogForAthlete } from "./resultsLog";

export type { FeedResult, RecapStandout, WeekendRecap } from "./home";
export { latestResults, weekendRecap, weeklyRecaps, meetLogRows } from "./home";

export type { XcResult, XcTeamRow, XcRunner, XcRace, XcMeet, XcResultRow, XcBest, XcListEntry, XcCourseRecord, XcChampFinish, XcTeamFinish, XcLogRow, XcLogSeason, XcBestTile } from "./xc";
export { xcResults, xcAthlete, xcOnlyAthletes, xcMeets, xcMeet, xcMeetBySlug, xcMeetSlug, xcYearOf, xcResultRows, xcResultsForAthlete, xcBestsForAthlete, xcAllTime, xcDistances, xcCourseRecords, xcChampFinishesFor, xcTeamChampFinishes, xcLogForAthlete, xcBestTilesForAthlete } from "./xc";

export { meetWeather } from "./weather";
