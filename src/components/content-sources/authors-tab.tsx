"use client";

import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Search, UserPlus, Users, Check, Import, Trash2, Globe, ChevronDown, ChevronRight } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { TOPIC_DATA } from "@/lib/topics";
import { getClientOrganizationContext } from "@/lib/organization/client";

import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import {
  useAdvancedOnboarding,
  useAdvancedOnboardingTarget,
} from "@/components/advanced-onboarding/advanced-onboarding-provider";

import { Loader } from "@/components/ui/loader";
/* eslint-disable @next/next/no-img-element */

interface AuthorGroup {
  id: string;
  name: string;
  created_at: string;
  twitter_list_is_own: boolean | null;
  is_public_reference?: boolean;
  twitter_list_id?: string | null;
}

interface RecommendedListItem {
  id: string;
  topic_id: string;
  twitter_list_id: string;
  name: string;
  description: string | null;
  member_count: number;
  curator_username: string | null;
  display_order: number;
}

interface ContentAuthor {
  id: string;
  twitter_user_id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  followers_count: number;
  profile_url: string | null;
  source: string;
  group_id: string | null;
  list_name: string | null;
}

interface RecommendedAuthor {
  id: string;
  twitter_user_id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  followers_count: number;
  profile_url: string | null;
}

interface TwitterFollowing {
  id: string;
  username: string;
  name: string;
  avatar?: string;
  description?: string;
  followersCount?: number;
}

interface TwitterList {
  id: string;
  name: string;
  description: string | null;
  member_count: number;
}

interface AuthorsTabProps {
  userAuthors: ContentAuthor[];
  recommendedAuthors: RecommendedAuthor[];
  authorImportQuota: {
    remainingPrivate: number;
    privateMonthlyLimit: number;
    remainingPublic: number;
    publicMonthlyLimit: number;
    resetDate: string;
  };
  onAuthorsChange: (authors: ContentAuthor[]) => void;
}

function formatFollowerCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${Math.floor(count / 1000)}K`;
  }
  return `${count}`;
}

function formatResetDate(resetDate: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(resetDate));
}

export function AuthorsTab({
  userAuthors,
  authorImportQuota,
  onAuthorsChange,
}: AuthorsTabProps) {
  const advancedOnboarding = useAdvancedOnboarding();
  const addPublicListTarget = useAdvancedOnboardingTarget(
    "authors-add-public-list",
  );
  const publicListDialogTarget = useAdvancedOnboardingTarget(
    "authors-public-list-dialog",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTab, setDialogTab] = useState<"following" | "recommended">(
    "following",
  );
  const [dialogSearchQuery, setDialogSearchQuery] = useState("");
  const [followingList, setFollowingList] = useState<TwitterFollowing[]>([]);
  const [loadingFollowing, setLoadingFollowing] = useState(false);
  const [recommendedAuthors, setRecommendedAuthors] = useState<
    RecommendedAuthor[]
  >([]);
  const [loadingRecommended, setLoadingRecommended] = useState(false);
  const [pendingAuthors, setPendingAuthors] = useState<
    Map<string, TwitterFollowing | RecommendedAuthor>
  >(new Map());
  const [isSaving, setIsSaving] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [twitterLists, setTwitterLists] = useState<TwitterList[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [selectedLists, setSelectedLists] = useState<Set<string>>(new Set());
  const [isImporting, setIsImporting] = useState(false);
  const [remainingPrivateImports, setRemainingPrivateImports] = useState(
    authorImportQuota.remainingPrivate,
  );
  const [remainingPublicImports, setRemainingPublicImports] = useState(
    authorImportQuota.remainingPublic,
  );

  // Groups state
  const [groups, setGroups] = useState<AuthorGroup[]>([]);
  // Delete group confirmation dialog state
  const [deleteGroupDialogOpen, setDeleteGroupDialogOpen] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState<AuthorGroup | null>(null);
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);

  // Public list dialog state
  const [publicListDialogOpen, setPublicListDialogOpen] = useState(false);
  const [allRecommendedLists, setAllRecommendedLists] = useState<
    RecommendedListItem[]
  >([]);
  const [loadingRecommendedLists, setLoadingRecommendedLists] = useState(false);
  const [publicListTopicFilter, setPublicListTopicFilter] = useState<
    string | null
  >(null);
  const [publicListSearch, setPublicListSearch] = useState("");
  const [addingPublicListId, setAddingPublicListId] = useState<string | null>(
    null,
  );

  const [maxAuthorGroups, setMaxAuthorGroups] = useState(5);
  const [limitedFreeTrial, setLimitedFreeTrial] = useState(false);
  const [hasAuthorsSource, setHasAuthorsSource] = useState(false);
  const [autoIncludeInSources, setAutoIncludeInSources] = useState(true);

  // Collapsible & selection state
  const EXPANDED_STORAGE_KEY = "authors-tab-expanded-groups";
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () => {
      try {
        const stored = localStorage.getItem(EXPANDED_STORAGE_KEY);
        return stored ? JSON.parse(stored) : {};
      } catch {
        return {};
      }
    },
  );
  const [selectedAuthors, setSelectedAuthors] = useState<
    Record<string, Set<string>>
  >({});
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const supabase = createClient();

  const followedTwitterIds = new Set(userAuthors.map((a) => a.twitter_user_id));
  const privateImportQuotaLabel = limitedFreeTrial
    ? "Private list imports are unavailable during the free trial"
    : `${remainingPrivateImports} / ${authorImportQuota.privateMonthlyLimit} authors from private groups can be added this month`;
  const publicImportQuotaLabel = `${remainingPublicImports} / ${authorImportQuota.publicMonthlyLimit} authors from public groups can be added this month`;

  useEffect(() => {
    setRemainingPrivateImports(authorImportQuota.remainingPrivate);
  }, [authorImportQuota.remainingPrivate]);

  useEffect(() => {
    setRemainingPublicImports(authorImportQuota.remainingPublic);
  }, [authorImportQuota.remainingPublic]);

  useEffect(() => {
    loadGroups();
    getClientOrganizationContext()
      .then((context) => {
        setLimitedFreeTrial(
          context.workspacePlan === "max" &&
            context.workspaceSubscriptionStatus === "trialing",
        );
      })
      .catch(() => {});
    fetch("/api/plans/check?feature=maxAuthorGroups")
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.max === "number") setMaxAuthorGroups(d.max);
      })
      .catch(() => {});
    fetch("/api/content-sources/priorities")
      .then((r) => r.json())
      .then((data) => {
        const hasAuthors = (data.priorities || []).some(
          (p: { source_type: string }) => p.source_type === "authors",
        );
        setHasAuthorsSource(hasAuthors);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Set collapsible defaults for new groups; persist to localStorage
  useEffect(() => {
    if (groups.length === 0) return;
    setExpandedGroups((prev) => {
      const next: Record<string, boolean> = {};
      let changed = false;
      groups.forEach((g, i) => {
        if (prev[g.id] !== undefined) {
          next[g.id] = prev[g.id];
        } else {
          changed = true;
          next[g.id] = i === 0 ? true : groups.length <= 3;
        }
      });
      if (changed) {
        try { localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify(next)); } catch {}
      }
      return next;
    });
  }, [groups]);

  const loadGroups = async () => {
    const context = await getClientOrganizationContext();

    const { data, error } = await supabase
      .from("author_groups")
      .select("*")
      .eq("user_id", context.accountUserId)
      .order("created_at", { ascending: true });

    if (!error && data) {
      setGroups(data);
    }
  };

  const deleteGroup = async (groupId: string) => {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return;
    setGroupToDelete(group);
    setDeleteGroupDialogOpen(true);
  };

  const confirmDeleteGroup = async () => {
    if (!groupToDelete) return;

    setIsDeletingGroup(true);
    try {
      const response = await fetch(
        `/api/content-sources/author-groups?groupId=${groupToDelete.id}`,
        { method: "DELETE" },
      );

      if (response.status === 429) {
        toast.error("Daily limit reached. Please try again tomorrow.");
        return;
      }

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to delete group");
      }

      setGroups(groups.filter((g) => g.id !== groupToDelete.id));

      // Remove authors that were in the deleted group
      onAuthorsChange(
        userAuthors.filter((a) => a.group_id !== groupToDelete.id),
      );

      toast.success("Group deleted");
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to delete group",
      );
    } finally {
      setIsDeletingGroup(false);
      setDeleteGroupDialogOpen(false);
      setGroupToDelete(null);
    }
  };

  const toggleGroupExpanded = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try { localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const toggleAuthorSelected = (groupId: string, authorId: string) => {
    setSelectedAuthors((prev) => {
      const groupSet = new Set(prev[groupId] || []);
      if (groupSet.has(authorId)) {
        groupSet.delete(authorId);
      } else {
        groupSet.add(authorId);
      }
      return { ...prev, [groupId]: groupSet };
    });
  };

  const toggleAllInGroup = (groupId: string, authors: ContentAuthor[]) => {
    setSelectedAuthors((prev) => {
      const groupSet = new Set(prev[groupId] || []);
      const allSelected = authors.every((a) => groupSet.has(a.id));
      if (allSelected) {
        return { ...prev, [groupId]: new Set() };
      } else {
        return { ...prev, [groupId]: new Set(authors.map((a) => a.id)) };
      }
    });
  };

  const getSelectedCount = () => {
    return Object.values(selectedAuthors).reduce(
      (sum, set) => sum + set.size,
      0,
    );
  };

  const clearAllSelections = () => {
    setSelectedAuthors({});
  };

  const bulkDeleteAuthors = async () => {
    const allIds: string[] = [];
    for (const set of Object.values(selectedAuthors)) {
      for (const id of set) {
        allIds.push(id);
      }
    }
    if (allIds.length === 0) return;

    setIsBulkDeleting(true);
    try {
      const response = await fetch("/api/content-sources/authors/bulk", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorIds: allIds }),
      });

      if (response.status === 429) {
        toast.error("Daily limit reached. Please try again tomorrow.");
        return;
      }

      if (response.status === 403) {
        const data = await response.json();
        toast.error(data.error || "Cannot delete these authors");
        return;
      }

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to delete authors");
      }

      const result = await response.json();
      const deletedSet = new Set(allIds);
      onAuthorsChange(userAuthors.filter((a) => !deletedSet.has(a.id)));
      clearAllSelections();
      toast.success(`Deleted ${result.deleted} authors`);
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to delete authors",
      );
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const totalGroupCount = groups.length;

  const openPublicListDialog = async () => {
    setPublicListSearch("");
    setPublicListTopicFilter(null);
    setPublicListDialogOpen(true);
    setLoadingRecommendedLists(true);
    try {
      const response = await fetch("/api/twitter/recommended-lists/all");
      if (!response.ok) throw new Error("Failed to fetch recommended lists");
      const data = await response.json();
      setAllRecommendedLists(data.lists || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load public lists");
    } finally {
      setLoadingRecommendedLists(false);
    }
  };

  const addPublicList = async (list: RecommendedListItem) => {
    if (totalGroupCount >= maxAuthorGroups) {
      toast.error(`Author group limit reached (${maxAuthorGroups}). Remove a group to add another.`);
      return;
    }

    setAddingPublicListId(list.twitter_list_id);
    try {
      const res = await fetch(
        "/api/content-sources/author-groups/add-public-list",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            twitterListId: list.twitter_list_id,
            name: list.name,
            authorCount: list.member_count,
          }),
        },
      );

      if (res.ok) {
        const { authorsAdded, group } = await res.json();
        setGroups([...groups, group]);
        setRemainingPublicImports((current) =>
          Math.max(0, current - authorsAdded),
        );

        // Fetch the newly stored authors for this group
        const { data: newAuthors } = await supabase
          .from("user_content_authors")
          .select("*")
          .eq("user_id", (await getClientOrganizationContext()).accountUserId)
          .eq("group_id", group.id);

        if (newAuthors && newAuthors.length > 0) {
          onAuthorsChange([...userAuthors, ...(newAuthors as ContentAuthor[])]);
        }

        if (autoIncludeInSources && hasAuthorsSource && group.id) {
          fetch("/api/content-sources/priorities", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              source_type: "authors",
              item_id: group.id,
            }),
          }).catch(console.error);
        }

        setPublicListDialogOpen(false);
        advancedOnboarding.completeActionStep("authors-public-list-dialog");
        toast.success(`Added "${list.name}" with its members`);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err?.error || "Failed to add public list");
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to add public list");
    } finally {
      setAddingPublicListId(null);
    }
  };

  // Get unique topic IDs from recommended lists for filter chips
  const availableTopicIds = useMemo(() => {
    const ids = new Set(allRecommendedLists.map((l) => l.topic_id));
    return TOPIC_DATA.filter((t) => ids.has(t.id));
  }, [allRecommendedLists]);

  // Filter recommended lists by topic and search
  const filteredRecommendedLists = useMemo(() => {
    let filtered = allRecommendedLists;
    if (publicListTopicFilter) {
      filtered = filtered.filter((l) => l.topic_id === publicListTopicFilter);
    }
    if (publicListSearch) {
      const q = publicListSearch.toLowerCase();
      filtered = filtered.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          (l.description?.toLowerCase().includes(q) ?? false),
      );
    }
    return filtered;
  }, [allRecommendedLists, publicListTopicFilter, publicListSearch]);

  // Set of twitter_list_ids already added as public references
  const addedPublicListIds = useMemo(
    () =>
      new Set(
        groups
          .filter((g) => g.is_public_reference && g.twitter_list_id)
          .map((g) => g.twitter_list_id!),
      ),
    [groups],
  );

  // Group authors by their group_id
  const groupedAuthors = useMemo(() => {
    const grouped: Record<string, ContentAuthor[]> = {};

    groups.forEach((group) => {
      grouped[group.id] = [];
    });

    // Sort authors into groups (skip authors with no group)
    userAuthors.forEach((author) => {
      if (!author.group_id || !grouped[author.group_id]) return;

      // Filter by search
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (
          !author.name.toLowerCase().includes(query) &&
          !author.username.toLowerCase().includes(query)
        ) {
          return;
        }
      }

      grouped[author.group_id].push(author);
    });

    return grouped;
  }, [userAuthors, groups, searchQuery]);

  // Groups the user can add authors to (all non-public groups)
  const selectableGroups = groups.filter((g) => !g.is_public_reference);

  const openDialog = async (preselectedGroupId?: string) => {
    setPendingAuthors(new Map());
    setSelectedGroupId(
      preselectedGroupId ??
        (selectableGroups.length === 1 ? selectableGroups[0].id : null),
    );
    setDialogOpen(true);
    setDialogTab("following");
    await loadFollowing();
  };

  const loadFollowing = async () => {
    if (followingList.length > 0) return;

    setLoadingFollowing(true);
    try {
      const response = await fetch("/api/twitter/following");
      if (!response.ok) throw new Error("Failed to fetch following");
      const data = await response.json();
      setFollowingList(data.following || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load your Twitter following list");
    } finally {
      setLoadingFollowing(false);
    }
  };

  const loadRecommendedAuthors = async (forceRefresh = false) => {
    if (recommendedAuthors.length > 0 && !forceRefresh) return;

    setLoadingRecommended(true);
    try {
      const response = await fetch("/api/twitter/recommended-authors");
      if (!response.ok) throw new Error("Failed to fetch recommended authors");
      const data = await response.json();
      setRecommendedAuthors(data.authors || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load recommended authors");
    } finally {
      setLoadingRecommended(false);
    }
  };

  const handleTabChange = async (tab: string) => {
    setDialogTab(tab as "following" | "recommended");
    if (tab === "recommended") {
      // Always fetch fresh data to get descriptions
      await loadRecommendedAuthors(true);
    }
  };

  const toggleAuthorSelection = (
    author: TwitterFollowing | RecommendedAuthor,
  ) => {
    const twitterId =
      "twitter_user_id" in author ? author.twitter_user_id : author.id;
    const newPending = new Map(pendingAuthors);

    if (newPending.has(twitterId)) {
      newPending.delete(twitterId);
    } else {
      newPending.set(twitterId, author);
    }
    setPendingAuthors(newPending);
  };

  const saveSelections = async () => {
    if (pendingAuthors.size === 0) {
      setDialogOpen(false);
      return;
    }

    if (!selectedGroupId) {
      toast.error("Please select a group");
      return;
    }

    setIsSaving(true);
    try {
      const authors: {
        twitter_user_id: string;
        username: string;
        name: string;
        avatar_url: string | null;
        description: string | null;
        followers_count: number;
        profile_url: string | null;
        source: string;
        group_id: string;
      }[] = [];

      pendingAuthors.forEach((author, twitterId) => {
        if (followedTwitterIds.has(twitterId)) return;

        const isRecommended = "twitter_user_id" in author;
        authors.push({
          twitter_user_id: isRecommended
            ? (author as RecommendedAuthor).twitter_user_id
            : (author as TwitterFollowing).id,
          username: author.username,
          name: author.name,
          avatar_url: isRecommended
            ? (author as RecommendedAuthor).avatar_url
            : (author as TwitterFollowing).avatar || null,
          description: author.description || null,
          followers_count: isRecommended
            ? (author as RecommendedAuthor).followers_count
            : (author as TwitterFollowing).followersCount || 0,
          profile_url: isRecommended
            ? (author as RecommendedAuthor).profile_url
            : `https://twitter.com/${author.username}`,
          source: isRecommended ? "recommended" : "following",
          group_id: selectedGroupId,
        });
      });

      if (authors.length > 0) {
        const response = await fetch("/api/content-sources/authors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ authors }),
        });

        if (response.status === 429) {
          toast.error("Daily limit reached. Please try again tomorrow.");
          return;
        }

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || "Failed to add authors");
        }

        const result = await response.json();
        onAuthorsChange([
          ...userAuthors,
          ...(result.authors as ContentAuthor[]),
        ]);

        // Sync each author to the group's Twitter list in background
        for (const a of result.authors as ContentAuthor[]) {
          fetch("/api/content-sources/author-groups/sync-members", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              groupId: a.group_id,
              authorTwitterUserId: a.twitter_user_id,
              action: "add",
            }),
          }).catch(console.error);
        }

        if (result.warning) {
          toast.warning(result.warning);
        }
      }

      setDialogOpen(false);
      toast.success(`Added ${authors.length} authors`);
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to add authors",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const removeAuthor = async (authorId: string) => {
    try {
      const response = await fetch(
        `/api/content-sources/authors?authorId=${authorId}`,
        { method: "DELETE" },
      );

      if (response.status === 429) {
        toast.error("Daily limit reached. Please try again tomorrow.");
        return;
      }

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to remove author");
      }

      onAuthorsChange(userAuthors.filter((a) => a.id !== authorId));
      toast.success("Author removed");
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to remove author",
      );
    }
  };

  const filteredFollowing = followingList.filter(
    (f) =>
      !followedTwitterIds.has(f.id) &&
      (f.name.toLowerCase().includes(dialogSearchQuery.toLowerCase()) ||
        f.username.toLowerCase().includes(dialogSearchQuery.toLowerCase())),
  );

  const filteredRecommended = recommendedAuthors.filter(
    (r) =>
      !followedTwitterIds.has(r.twitter_user_id) &&
      (r.name.toLowerCase().includes(dialogSearchQuery.toLowerCase()) ||
        r.username.toLowerCase().includes(dialogSearchQuery.toLowerCase())),
  );

  const openImportDialog = async () => {
    setSelectedLists(new Set());
    setImportDialogOpen(true);
    await loadTwitterLists();
  };

  const loadTwitterLists = async () => {
    setLoadingLists(true);
    try {
      const response = await fetch("/api/twitter/lists");
      if (!response.ok) throw new Error("Failed to fetch lists");
      const data = await response.json();
      setTwitterLists(data.lists || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load your Twitter lists");
    } finally {
      setLoadingLists(false);
    }
  };

  const toggleListSelection = (listId: string) => {
    const newSelected = new Set(selectedLists);
    if (newSelected.has(listId)) {
      newSelected.delete(listId);
    } else {
      newSelected.add(listId);
    }
    setSelectedLists(newSelected);
  };

  const importSelectedLists = async () => {
    if (selectedLists.size === 0) return;

    // Check if any selected list already exists as a group
    const existingGroups: string[] = [];
    for (const listId of selectedLists) {
      const list = twitterLists.find((l) => l.id === listId);
      if (list) {
        const existingGroup = groups.find(
          (g) => g.name.toLowerCase() === list.name.toLowerCase(),
        );
        if (existingGroup) {
          existingGroups.push(list.name);
        }
      }
    }

    if (existingGroups.length > 0) {
      toast.error(
        `Group${existingGroups.length > 1 ? "s" : ""} already exists: ${existingGroups.join(", ")}`,
      );
      return;
    }

    setIsImporting(true);
    try {
      for (const listId of selectedLists) {
        const list = twitterLists.find((l) => l.id === listId);
        if (!list) continue;

        const response = await fetch(
          "/api/content-sources/author-groups/import-list",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sourceTwitterListId: listId,
              name: list.name,
              authorCount: list.member_count,
            }),
          },
        );

        const data = await response.json();

        if (!response.ok) {
          if (
            data.code === "LIMIT_REACHED" ||
            data.code === "TRIAL_RESTRICTED"
          ) {
            toast.error(data.error);
            break;
          }
          throw new Error(data.error || "Failed to import list");
        }

        if (autoIncludeInSources && hasAuthorsSource && data.group?.id) {
          fetch("/api/content-sources/priorities", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              source_type: "authors",
              item_id: data.group.id,
            }),
          }).catch(console.error);
        }

        toast.success(
          `Imported ${data.authorsAdded} authors from "${list.name}"`,
        );
        setRemainingPrivateImports((current) =>
          Math.max(0, current - list.member_count),
        );
      }

      // Refresh groups and authors
      await loadGroups();
      const { data: refreshedAuthors } = await supabase
        .from("user_content_authors")
        .select("*")
        .eq("user_id", (await getClientOrganizationContext()).accountUserId)
        .order("created_at", { ascending: false });
      if (refreshedAuthors) {
        onAuthorsChange(refreshedAuthors as ContentAuthor[]);
      }

      setImportDialogOpen(false);
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to import list members",
      );
    } finally {
      setIsImporting(false);
    }
  };

  const totalAuthors = Object.values(groupedAuthors).flat().length;

  return (
    <>
      <div className="space-y-6">
        {userAuthors.length > 0 && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search authors..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9" />
          </div>
        )}
        <div className="flex gap-2 flex-wrap">
          <Button
            ref={addPublicListTarget.ref}
            variant="outline"
            onClick={() => {
              addPublicListTarget.onClick();
              openPublicListDialog();
            }}
            className={cn(addPublicListTarget.isActive && "relative z-[70]")}
          >
            <Globe className="h-4 w-4 mr-2" />
            Add Public List
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  variant="outline"
                  onClick={openImportDialog}
                  disabled={limitedFreeTrial}
                >
                  <Import className="h-4 w-4 mr-2" />
                  Import List
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[260px]">
              <p className="text-xs">
                {limitedFreeTrial
                  ? "Free trials allow one public list total. Private list imports unlock after the trial ends."
                  : `Private list imports reset on ${formatResetDate(authorImportQuota.resetDate)}.`}
              </p>
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="inline-flex items-center rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground cursor-default">
                {privateImportQuotaLabel}
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[260px]">
              <p className="text-xs">
                {limitedFreeTrial
                  ? "Free trials allow one public list total."
                  : `Private list imports reset on ${formatResetDate(authorImportQuota.resetDate)}.`}
              </p>
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="inline-flex items-center rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground cursor-default">
                {publicImportQuotaLabel}
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[260px]">
              <p className="text-xs">
                Public list imports reset on{" "}
                {formatResetDate(authorImportQuota.resetDate)}.
              </p>
            </TooltipContent>
          </Tooltip>
        </div>

        {/* Bulk Action Bar */}
        {getSelectedCount() > 0 && (
          <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2">
            <span className="text-sm font-medium">
              {getSelectedCount()} selected
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={clearAllSelections}
              className="h-7 px-2 text-xs"
            >
              Clear
            </Button>
            <div className="flex-1" />
            <Button
              variant="destructive"
              size="sm"
              onClick={bulkDeleteAuthors}
              disabled={isBulkDeleting}
              className="h-7"
            >
              {isBulkDeleting && (
                <Loader className="h-3.5 w-3.5 mr-1.5" />
              )}
              Delete Selected
            </Button>
          </div>
        )}

        {/* Groups Display */}
        <div className="space-y-4">
          {groups.map((group) => {
            const canAddAuthors = !group.is_public_reference;
            const groupAuthors = groupedAuthors[group.id] || [];
            const isExpanded = expandedGroups[group.id] ?? false;
            const groupSelected = selectedAuthors[group.id] || new Set();

            return (
              <AuthorGroupSection
                key={group.id}
                groupId={group.id}
                groupName={group.name}
                authors={groupAuthors}
                isExpanded={isExpanded}
                onToggleExpanded={() => toggleGroupExpanded(group.id)}
                selectedIds={groupSelected}
                onToggleAuthor={(authorId) =>
                  toggleAuthorSelected(group.id, authorId)
                }
                onToggleAll={() => toggleAllInGroup(group.id, groupAuthors)}
                onRemoveAuthor={removeAuthor}
                onDeleteGroup={() => deleteGroup(group.id)}
                onAddAuthors={
                  canAddAuthors ? () => openDialog(group.id) : undefined
                }
                isPublicReference={group.is_public_reference}
              />
            );
          })}

          {totalAuthors === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              No authors added yet. Click &apos;Add Authors&apos; to get
              started.
            </div>
          )}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-200! max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Add Content Authors</DialogTitle>
          </DialogHeader>

          <Tabs value={dialogTab} onValueChange={handleTabChange}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="following">
                <UserPlus className="h-4 w-4 mr-2" />
                My Following
              </TabsTrigger>
              <TabsTrigger value="recommended">
                <Users className="h-4 w-4 mr-2" />
                Recommended
              </TabsTrigger>
            </TabsList>

            <div className="relative my-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search authors..."
                value={dialogSearchQuery}
                onChange={(e) => setDialogSearchQuery(e.target.value)}
                className="pl-9" />
            </div>

            <TabsContent
              value="following"
              className="flex-1 overflow-y-auto max-h-[400px]"
            >
              {loadingFollowing ? (
                <div className="flex items-center justify-center py-8">
                  <Loader className="h-6 w-6 text-muted-foreground" />
                </div>
              ) : filteredFollowing.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  {followingList.length === 0
                    ? "No accounts found in your following list."
                    : "All matching accounts are already added or no matches found."}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {filteredFollowing.map((following) => (
                    <AuthorCard
                      key={following.id}
                      author={{
                        id: following.id,
                        twitter_user_id: following.id,
                        username: following.username,
                        name: following.name,
                        avatar_url: following.avatar || null,
                        description: following.description || null,
                        followers_count: following.followersCount || 0,
                        profile_url: `https://twitter.com/${following.username}`,
                        source: "following",
                        group_id: null,
                        list_name: null,
                      }}
                      isSelected={pendingAuthors.has(following.id)}
                      onClick={() =>
                        toggleAuthorSelection(following)
                      }
                    />
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent
              value="recommended"
              className="flex-1 overflow-y-auto max-h-[400px]"
            >
              {loadingRecommended ? (
                <div className="flex items-center justify-center py-8">
                  <Loader className="h-6 w-6 text-muted-foreground" />
                </div>
              ) : filteredRecommended.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  {recommendedAuthors.length === 0
                    ? "No recommended authors available. Follow more communities to see recommendations."
                    : "All recommended authors are already added or no matches found."}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {filteredRecommended.map((author) => (
                    <AuthorCard
                      key={author.id}
                      author={{
                        ...author,
                        source: "recommended",
                        group_id: null,
                        list_name: null,
                      }}
                      isSelected={pendingAuthors.has(author.twitter_user_id)}
                      onClick={() =>
                        toggleAuthorSelection(author)
                      }
                    />
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>

          <DialogFooter className="mt-4">
            <div className="flex items-center justify-between w-full gap-3">
              <span className="text-sm text-muted-foreground whitespace-nowrap">
                {pendingAuthors.size} selected
              </span>
              <div className="flex items-center gap-2">
                <Select
                  value={selectedGroupId ?? ""}
                  onValueChange={(v) => setSelectedGroupId(v)}
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Select group..." />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableGroups.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  onClick={saveSelections}
                  disabled={
                    isSaving || pendingAuthors.size === 0 || !selectedGroupId
                  }
                >
                  {isSaving && (
                    <Loader className="h-4 w-4 mr-2" />
                  )}
                  Add {pendingAuthors.size} Authors
                </Button>
              </div>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Import from your X List</DialogTitle>
          </DialogHeader>

          <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-sm">
            <span className="text-muted-foreground">
              Private import quota
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="font-medium cursor-default">
                  {privateImportQuotaLabel}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[260px]">
                <p className="text-xs">
                  Resets on {formatResetDate(authorImportQuota.resetDate)}.
                </p>
              </TooltipContent>
            </Tooltip>
          </div>

          {loadingLists ? (
            <div className="flex items-center justify-center py-8">
              <Loader className="h-6 w-6 text-muted-foreground" />
            </div>
          ) : twitterLists.filter(
              (l) =>
                !l.name.endsWith("(Commeta Group)") && !l.name.endsWith("(CG)"),
            ).length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No lists found on your Twitter account.
            </div>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {twitterLists
                .filter(
                  (l) =>
                    !l.name.endsWith("(Commeta Group)") &&
                    !l.name.endsWith("(CG)"),
                )
                .map((list) => {
                  const existingGroup = groups.find(
                    (g) => g.name.toLowerCase() === list.name.toLowerCase(),
                  );
                  const isDisabled = !!existingGroup;

                  return (
                    <div
                      key={list.id}
                      onClick={() =>
                        !isDisabled && toggleListSelection(list.id)
                      }
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) =>
                        !isDisabled &&
                        e.key === "Enter" &&
                        toggleListSelection(list.id)
                      }
                      className={cn(
                        "flex items-center justify-between p-3 rounded-lg border transition-all",
                        isDisabled
                          ? "border-border bg-muted/50 cursor-not-allowed opacity-60"
                          : selectedLists.has(list.id)
                            ? "border-primary ring-2 ring-primary/20 bg-primary/5 cursor-pointer"
                            : "border-border hover:border-primary/50 cursor-pointer",
                      )}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-sm">{list.name}</h4>
                          {isDisabled && (
                            <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                              Imported
                            </span>
                          )}
                        </div>
                        {list.description && (
                          <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                            {list.description}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground mt-1">
                          {list.member_count > 0 ? `${list.member_count} members` : "Members unknown"}
                        </p>
                      </div>
                      {!isDisabled && selectedLists.has(list.id) && (
                        <Check className="h-5 w-5 text-primary flex-shrink-0 ml-2" />
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          {hasAuthorsSource && (
            <div className="flex items-center space-x-2">
              <Checkbox
                id="auto-include-import"
                checked={autoIncludeInSources}
                onCheckedChange={(checked) =>
                  setAutoIncludeInSources(checked === true)
                }
              />
              <label
                htmlFor="auto-include-import"
                className="text-sm text-muted-foreground cursor-pointer select-none"
              >
                Include in content sources
              </label>
            </div>
          )}

          <DialogFooter className="mt-4">
            <div className="flex items-center justify-between w-full">
              <span className="text-sm text-muted-foreground">
                {selectedLists.size} lists selected
              </span>
              <Button
                onClick={importSelectedLists}
                disabled={isImporting || selectedLists.size === 0}
              >
                {isImporting && (
                  <Loader className="h-4 w-4 mr-2" />
                )}
                Import Members
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Group Confirmation Dialog */}
      <Dialog
        open={deleteGroupDialogOpen}
        onOpenChange={setDeleteGroupDialogOpen}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Group</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground">
              Are you sure you want to delete{" "}
              <strong>{groupToDelete?.name}</strong>?
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              All authors in this group will be removed.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDeleteGroupDialogOpen(false);
                setGroupToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDeleteGroup}
              disabled={isDeletingGroup}
            >
              {isDeletingGroup && (
                <Loader className="h-4 w-4 mr-2" />
              )}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Public List Dialog */}
      <Dialog
        open={publicListDialogOpen}
        onOpenChange={setPublicListDialogOpen}
      >
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col overflow-hidden">
          <div
            ref={publicListDialogTarget.ref}
            className={cn(
              "-m-6 flex flex-1 min-h-0 flex-col gap-4 rounded-lg p-6 pr-12",
              publicListDialogTarget.isActive && "relative z-[70]",
            )}
          >
            <DialogHeader className="shrink-0">
              <DialogTitle>Add Public List</DialogTitle>
            </DialogHeader>

            {totalGroupCount >= maxAuthorGroups && (
              <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-sm text-yellow-700 dark:text-yellow-400">
                You&apos;ve reached the maximum of {maxAuthorGroups} author
                groups. Remove one to add another.
              </div>
            )}

            {availableTopicIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setPublicListTopicFilter(null)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-medium transition-colors",
                    !publicListTopicFilter
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80",
                  )}
                >
                  All
                </button>
                {availableTopicIds.map((topic) => (
                  <button
                    key={topic.id}
                    onClick={() =>
                      setPublicListTopicFilter(
                        publicListTopicFilter === topic.id ? null : topic.id,
                      )
                    }
                    className={cn(
                      "px-2.5 py-1 rounded-full text-xs font-medium transition-colors",
                      publicListTopicFilter === topic.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80",
                    )}
                  >
                    {topic.name}
                  </button>
                ))}
              </div>
            )}

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search lists..."
                value={publicListSearch}
                onChange={(e) => setPublicListSearch(e.target.value)}
                className="pl-9" />
            </div>

            {loadingRecommendedLists ? (
              <div className="flex items-center justify-center py-8">
                <Loader className="h-6 w-6 text-muted-foreground" />
              </div>
            ) : filteredRecommendedLists.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No lists found.
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <div className="space-y-2">
                  {filteredRecommendedLists.map((list) => {
                    const isAdded = addedPublicListIds.has(list.twitter_list_id);
                    const isAdding = addingPublicListId === list.twitter_list_id;
                    const topicName = TOPIC_DATA.find(
                      (t) => t.id === list.topic_id,
                    )?.name;

                    return (
                      <div
                        key={list.id}
                        className={cn(
                          "flex items-center justify-between p-3 rounded-lg border transition-all",
                          isAdded
                            ? "border-border bg-muted/50 opacity-60"
                            : "border-border hover:border-primary/50",
                        )}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="font-medium text-sm">{list.name}</h4>
                            {topicName && (
                              <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                {topicName}
                              </span>
                            )}
                            {isAdded && (
                              <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded font-medium">
                                Added
                              </span>
                            )}
                          </div>
                          {list.description && (
                            <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                              {list.description}
                            </p>
                          )}
                          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                            <span>{list.member_count > 0 ? `${list.member_count} members` : "Members unknown"}</span>
                            {list.curator_username && (
                              <span>@{list.curator_username}</span>
                            )}
                          </div>
                        </div>
                        {!isAdded && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => addPublicList(list)}
                            disabled={
                              isAdding || totalGroupCount >= maxAuthorGroups
                            }
                            className="ml-2 shrink-0"
                          >
                            {isAdding ? (
                              <Loader className="h-3.5 w-3.5" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {hasAuthorsSource && (
              <div className="flex items-center space-x-2 pt-2 shrink-0">
                <Checkbox
                  id="auto-include-authors"
                  checked={autoIncludeInSources}
                  onCheckedChange={(checked) =>
                    setAutoIncludeInSources(checked === true)
                  }
                />
                <label
                  htmlFor="auto-include-authors"
                  className="text-sm text-muted-foreground cursor-pointer select-none"
                >
                  Include in content sources
                </label>
              </div>
            )}

            <div className="text-xs text-muted-foreground text-center pt-2 shrink-0">
              {totalGroupCount} of {maxAuthorGroups} author groups used
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface AuthorGroupSectionProps {
  groupId: string | null;
  groupName: string;
  authors: ContentAuthor[];
  isExpanded: boolean;
  onToggleExpanded: () => void;
  selectedIds: Set<string>;
  onToggleAuthor: (authorId: string) => void;
  onToggleAll: () => void;
  onRemoveAuthor: (authorId: string) => void;
  onDeleteGroup?: () => void;
  onAddAuthors?: () => void;
  isPublicReference?: boolean;
}

function AuthorGroupSection({
  groupName,
  authors,
  isExpanded,
  onToggleExpanded,
  selectedIds,
  onToggleAuthor,
  onToggleAll,
  onRemoveAuthor,
  onDeleteGroup,
  onAddAuthors,
  isPublicReference,
}: AuthorGroupSectionProps) {
  const allSelected =
    authors.length > 0 && authors.every((a) => selectedIds.has(a.id));
  const someSelected =
    authors.some((a) => selectedIds.has(a.id)) && !allSelected;

  return (
    <div className="border rounded-xl transition-all border-border overflow-hidden">
      {/* Collapsible header */}
      <div
        className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-muted/30 transition-colors"
        onClick={onToggleExpanded}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && onToggleExpanded()}
      >
        <div className="flex items-center gap-2">
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
          <h3 className="font-semibold">{groupName}</h3>
          <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
            {authors.length}
          </span>
        </div>
        <div
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {isPublicReference && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-[10px] font-medium text-blue-600 dark:text-blue-400 bg-blue-500/10 px-2 py-1 rounded-full flex items-center gap-1 cursor-default">
                  <Globe className="h-3 w-3" />
                  Public List
                </span>
              </TooltipTrigger>
              <TooltipContent side="left" className="max-w-[200px]">
                Public lists are read-only references. Members cannot be added,
                removed, or modified.
              </TooltipContent>
            </Tooltip>
          )}
          {onAddAuthors && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onAddAuthors}
              className="h-8 px-2 text-muted-foreground hover:text-foreground"
            >
              <Plus className="h-4 w-4 mr-1" />
              <span className="text-xs">Add</span>
            </Button>
          )}
          {onDeleteGroup && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onDeleteGroup}
              className="text-destructive hover:text-destructive h-8 w-8 p-0"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Table body — shown when expanded */}
      {isExpanded && (
        <>
          {authors.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4 border-t">
              No authors in this group
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {!isPublicReference && (
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allSelected}
                        {...(someSelected ? { "data-state": "indeterminate" as const } : {})}
                        onCheckedChange={() => onToggleAll()}
                      />
                    </TableHead>
                  )}
                  <TableHead>Author</TableHead>
                  <TableHead className="text-right w-24">Followers</TableHead>
                  {!isPublicReference && (
                    <TableHead className="w-12" />
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {authors.map((author) => (
                  <AuthorTableRow
                    key={author.id}
                    author={author}
                    isSelected={selectedIds.has(author.id)}
                    onToggleSelect={() => onToggleAuthor(author.id)}
                    onRemove={() => onRemoveAuthor(author.id)}
                    isPublicReference={isPublicReference}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  );
}

interface AuthorTableRowProps {
  author: ContentAuthor;
  isSelected: boolean;
  onToggleSelect: () => void;
  onRemove: () => void;
  isPublicReference?: boolean;
}

function AuthorTableRow({
  author,
  isSelected,
  onToggleSelect,
  onRemove,
  isPublicReference,
}: AuthorTableRowProps) {
  return (
    <TableRow data-state={isSelected ? "selected" : undefined}>
      {!isPublicReference && (
        <TableCell className="w-10">
          <Checkbox
            checked={isSelected}
            onCheckedChange={onToggleSelect}
          />
        </TableCell>
      )}
      <TableCell>
        <div className="flex items-center gap-2.5">
          <div className="relative h-7 w-7 rounded-full overflow-hidden bg-muted shrink-0">
            {author.avatar_url ? (
              <img
                src={author.avatar_url}
                alt=""
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                  e.currentTarget.nextElementSibling?.classList.remove(
                    "hidden",
                  );
                }}
              />
            ) : null}
            <div
              className={cn(
                "h-full w-full flex items-center justify-center text-muted-foreground text-xs font-medium absolute inset-0",
                author.avatar_url && "hidden",
              )}
            >
              {author.name[0]?.toUpperCase()}
            </div>
          </div>
          <div className="min-w-0">
            <span className="text-sm font-medium">{author.name}</span>
            <span className="text-xs text-muted-foreground ml-1.5">
              @{author.username}
            </span>
          </div>
        </div>
      </TableCell>
      <TableCell className="text-right text-muted-foreground">
        {formatFollowerCount(author.followers_count)}
      </TableCell>
      {!isPublicReference && (
        <TableCell className="w-12">
          <Button
            variant="ghost"
            size="sm"
            onClick={onRemove}
            className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </TableCell>
      )}
    </TableRow>
  );
}

interface AuthorCardProps {
  author: ContentAuthor;
  isSelected?: boolean;
  onClick?: () => void;
}

function AuthorCard({ author, isSelected, onClick }: AuthorCardProps) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      className={cn(
        "relative flex flex-col rounded-xl border p-3 transition-all text-left w-full",
        onClick && "cursor-pointer",
        isSelected
          ? "border-primary ring-2 ring-primary/20"
          : "border-border hover:border-primary/50",
      )}
    >
      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 rounded-full overflow-hidden bg-muted shrink-0">
          {author.avatar_url ? (
            <img
              src={author.avatar_url}
              alt=""
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                e.currentTarget.nextElementSibling?.classList.remove("hidden");
              }}
            />
          ) : null}
          <div
            className={cn(
              "h-full w-full flex items-center justify-center text-muted-foreground text-sm font-medium absolute inset-0",
              author.avatar_url && "hidden",
            )}
          >
            {author.name[0]?.toUpperCase()}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-medium text-sm line-clamp-1">{author.name}</h4>
          <p className="text-xs text-muted-foreground">@{author.username}</p>
        </div>
      </div>

      {author.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 mt-2">
          {author.description}
        </p>
      )}

      <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
        <span>{formatFollowerCount(author.followers_count)} followers</span>
      </div>
    </div>
  );
}
