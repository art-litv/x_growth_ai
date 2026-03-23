"use client";

import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface TimezoneSelectProps {
  value: string;
  onChange: (value: string) => void;
}

interface TimezoneOption {
  keywords: string[];
  label: string;
  searchValue: string;
  value: string;
}

const PREFERRED_TIMEZONES = [
  "UTC",
  "Pacific/Midway",
  "Pacific/Honolulu",
  "America/Anchorage",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Toronto",
  "America/Halifax",
  "America/Vancouver",
  "America/Caracas",
  "America/Mexico_City",
  "America/Bogota",
  "America/Lima",
  "America/Santiago",
  "America/Argentina/Buenos_Aires",
  "America/Sao_Paulo",
  "Atlantic/Azores",
  "Europe/Lisbon",
  "Europe/Dublin",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Amsterdam",
  "Europe/Rome",
  "Europe/Zurich",
  "Europe/Vienna",
  "Europe/Prague",
  "Europe/Warsaw",
  "Europe/Stockholm",
  "Europe/Oslo",
  "Europe/Copenhagen",
  "Europe/Kyiv",
  "Europe/Helsinki",
  "Europe/Moscow",
  "Africa/Cairo",
  "Africa/Casablanca",
  "Africa/Johannesburg",
  "Asia/Jerusalem",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Dhaka",
  "Asia/Bangkok",
  "Asia/Jakarta",
  "Asia/Shanghai",
  "Asia/Hong_Kong",
  "Asia/Singapore",
  "Asia/Manila",
  "Asia/Seoul",
  "Asia/Tokyo",
  "Australia/Perth",
  "Australia/Sydney",
  "Pacific/Auckland",
] as const;

const CANONICAL_TIMEZONE_ALIASES: Record<string, string> = {
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "Asia/Calcutta": "Asia/Kolkata",
  "Europe/Kiev": "Europe/Kyiv",
};

const TIMEZONE_KEYWORDS: Partial<Record<string, string[]>> = {
  UTC: ["utc", "coordinated universal time", "gmt"],
  "Pacific/Honolulu": ["hawaii", "honolulu"],
  "America/Anchorage": ["anchorage", "alaska"],
  "America/Los_Angeles": [
    "los angeles",
    "la",
    "pacific time",
    "pst",
    "california",
    "west coast",
    "usa",
    "united states",
    "us",
  ],
  "America/Denver": [
    "denver",
    "mountain time",
    "mst",
    "usa",
    "united states",
    "us",
  ],
  "America/Chicago": [
    "chicago",
    "central time",
    "cst",
    "usa",
    "united states",
    "us",
  ],
  "America/New_York": [
    "new york",
    "nyc",
    "eastern time",
    "est",
    "usa",
    "united states",
    "us",
  ],
  "America/Toronto": ["toronto", "ontario", "canada"],
  "America/Halifax": ["halifax", "nova scotia", "atlantic canada", "canada"],
  "America/Vancouver": ["vancouver", "british columbia", "canada"],
  "America/Caracas": ["caracas", "venezuela"],
  "America/Mexico_City": ["mexico city", "cdmx", "mexico"],
  "America/Bogota": ["bogota", "colombia"],
  "America/Lima": ["lima", "peru"],
  "America/Santiago": ["santiago", "chile"],
  "America/Argentina/Buenos_Aires": [
    "buenos aires",
    "argentina",
  ],
  "America/Sao_Paulo": ["sao paulo", "sao", "são paulo", "brazil", "brasil"],
  "Atlantic/Azores": ["azores"],
  "Europe/Lisbon": ["lisbon", "portugal"],
  "Europe/Dublin": ["dublin", "ireland"],
  "Europe/London": [
    "london",
    "uk",
    "united kingdom",
    "britain",
    "great britain",
    "england",
  ],
  "Europe/Madrid": ["madrid", "spain", "espana", "españa"],
  "Europe/Paris": ["paris", "france"],
  "Europe/Berlin": ["berlin", "germany", "deutschland"],
  "Europe/Amsterdam": ["amsterdam", "netherlands", "holland"],
  "Europe/Rome": ["rome", "italy"],
  "Europe/Zurich": ["zurich", "switzerland"],
  "Europe/Vienna": ["vienna", "austria"],
  "Europe/Prague": ["prague", "czech republic", "czechia"],
  "Europe/Warsaw": ["warsaw", "poland"],
  "Europe/Stockholm": ["stockholm", "sweden"],
  "Europe/Oslo": ["oslo", "norway"],
  "Europe/Copenhagen": ["copenhagen", "denmark"],
  "Europe/Kyiv": ["kyiv", "kiev", "ukraine"],
  "Europe/Helsinki": ["helsinki", "finland", "athens", "greece"],
  "Europe/Moscow": ["moscow", "russia"],
  "Africa/Cairo": ["cairo", "egypt"],
  "Africa/Casablanca": ["casablanca", "morocco"],
  "Africa/Johannesburg": ["johannesburg", "south africa"],
  "Asia/Jerusalem": ["jerusalem", "israel"],
  "Asia/Dubai": ["dubai", "uae", "united arab emirates"],
  "Asia/Riyadh": ["riyadh", "saudi arabia", "saudi"],
  "Asia/Karachi": ["karachi", "pakistan"],
  "Asia/Kolkata": [
    "kolkata",
    "calcutta",
    "mumbai",
    "new delhi",
    "delhi",
    "india",
  ],
  "Asia/Dhaka": ["dhaka", "bangladesh"],
  "Asia/Bangkok": ["bangkok", "thailand"],
  "Asia/Jakarta": ["jakarta", "indonesia"],
  "Asia/Shanghai": ["shanghai", "beijing", "china"],
  "Asia/Hong_Kong": ["hong kong"],
  "Asia/Singapore": ["singapore"],
  "Asia/Manila": ["manila", "philippines"],
  "Asia/Seoul": ["seoul", "south korea", "korea"],
  "Asia/Tokyo": ["tokyo", "japan"],
  "Australia/Perth": ["perth", "western australia", "australia"],
  "Australia/Sydney": ["sydney", "nsw", "australia"],
  "Pacific/Auckland": ["auckland", "new zealand", "nz"],
};

const timezones = buildTimezoneOptions();

function normalizeTimezone(timezone: string) {
  return CANONICAL_TIMEZONE_ALIASES[timezone] ?? timezone;
}

function getSupportedTimezones() {
  if (typeof Intl.supportedValuesOf !== "function") {
    return [];
  }

  return Intl.supportedValuesOf("timeZone");
}

function buildTimezoneOptions(): TimezoneOption[] {
  const seen = new Set<string>();
  const orderedTimezones = [...PREFERRED_TIMEZONES, ...getSupportedTimezones()];
  const options: TimezoneOption[] = [];

  for (const timezone of orderedTimezones) {
    const normalizedTimezone = normalizeTimezone(timezone);

    if (seen.has(normalizedTimezone)) {
      continue;
    }

    seen.add(normalizedTimezone);
    options.push(createTimezoneOption(normalizedTimezone));
  }

  return options;
}

function createTimezoneOption(timezone: string): TimezoneOption {
  const keywords = Array.from(
    new Set([
      timezone,
      timezone.toLowerCase(),
      timezone.replaceAll("/", " "),
      timezone.replaceAll("/", " ").replaceAll("_", " "),
      ...getGeneratedKeywords(timezone),
      ...(TIMEZONE_KEYWORDS[timezone] ?? []),
    ])
  );

  const label = `(${formatGmtOffset(timezone)}) ${formatTimezoneName(timezone)}`;

  return {
    keywords,
    label,
    searchValue: [label, ...keywords].join(" "),
    value: timezone,
  };
}

function getGeneratedKeywords(timezone: string) {
  if (timezone === "UTC") {
    return ["utc"];
  }

  const parts = timezone.split("/");

  return parts.flatMap((part) => {
    const humanized = part.replaceAll("_", " ");
    return [part.toLowerCase(), humanized.toLowerCase()];
  });
}

function formatTimezoneName(timezone: string) {
  if (timezone === "UTC") {
    return "UTC";
  }

  return timezone
    .split("/")
    .map((part) => part.replaceAll("_", " "))
    .join(" / ");
}

function formatGmtOffset(timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
    timeZoneName: "shortOffset",
  });
  const offsetValue = formatter
    .formatToParts(new Date())
    .find((part) => part.type === "timeZoneName")?.value;

  if (!offsetValue || offsetValue === "GMT") {
    return "GMT+00:00";
  }

  const match = /^GMT([+-]\d{1,2})(?::(\d{2}))?$/.exec(offsetValue);

  if (!match) {
    return offsetValue;
  }

  const hours = match[1];
  const minutes = match[2] ?? "00";
  const normalizedHours = hours.startsWith("-")
    ? `-${hours.slice(1).padStart(2, "0")}`
    : `+${hours.slice(1).padStart(2, "0")}`;

  return `GMT${normalizedHours}:${minutes}`;
}

export function TimezoneSelect({ value, onChange }: TimezoneSelectProps) {
  const [open, setOpen] = React.useState(false);
  const normalizedValue = normalizeTimezone(value);

  const selectedTimezone = timezones.find(
    (timezone) => timezone.value === normalizedValue
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className="truncate">
            {selectedTimezone ? selectedTimezone.label : value || "Select timezone..."}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[400px] p-0">
        <Command>
          <CommandInput placeholder="Search city, country, or timezone..." />
          <CommandList>
            <CommandEmpty>No timezone found.</CommandEmpty>
            <CommandGroup>
              {timezones.map((timezone) => (
                <CommandItem
                  key={timezone.value}
                  value={timezone.searchValue}
                  keywords={timezone.keywords}
                  onSelect={() => {
                    onChange(timezone.value);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      normalizedValue === timezone.value
                        ? "opacity-100"
                        : "opacity-0"
                    )}
                  />
                  {timezone.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
