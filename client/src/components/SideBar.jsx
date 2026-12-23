import {
  Check,
  Loader2,
  LogOut,
  MessageSquare,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import getConversations from "../features/getConversations.js";
import createConversation from "../features/createConversation.js";
import editConversation from "../features/editConversation.js";
import deleteConversation from "../features/deleteConversation.js";
import logout from "../features/logout.js";
import {
  addConversation,
  deleteConversation as deleteConversationAction,
  setConversations,
  setSelectedConversation,
  setConversationTitle,
} from "../redux/conversationSlice.js";
import { setUserData } from "../redux/userSlice.js";
import BillingModal from "./BillingModal.jsx";
import Logo from "./Logo.jsx";
import ThemeSwitch from "./ThemeSwitch.jsx";
import { PLANS } from "../lib/data.js";

export default function SideBar() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const [editingConvId, setEditingConvId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [deletingConvId, setDeletingConvId] = useState(null);
  const [showBilling, setShowBilling] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const dispatch = useDispatch();
  const { conversations, selectedConversation } = useSelector(
    (state) => state.conversation,
  );
  const { userData } = useSelector((state) => state.user);

  const safeConversations = Array.isArray(conversations)
    ? conversations.filter(Boolean)
    : [];

  const plan = PLANS[userData?.planId] ?? PLANS["free"];
  const credits = userData?.credits ?? plan.credits;

  useEffect(() => {
    let isMounted = true;
    async function fetchConversations() {
      try {
        const data = await getConversations();
        if (isMounted && data) {
          dispatch(setConversations(Array.isArray(data) ? data : []));
        }
      } catch {
        // Retry
        try {
          const data = await getConversations();
          if (isMounted && data) {
            dispatch(setConversations(Array.isArray(data) ? data : []));
          }
        } catch (error) {
          console.error("[Fetch-Conversations-Error]", {
            status: error.response?.status,
            message: error.message,
            data: error.response?.data,
          });
        }
      }
    }
    fetchConversations();
    return () => {
      isMounted = false;
    };
  }, [dispatch]);

  async function handleCreateConversation() {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const data = await createConversation();
      if (data && data._id) {
        dispatch(addConversation(data));
        dispatch(setSelectedConversation(data));
        setIsMobileOpen(false);
      } else {
        alert("Could not create a chat. Please try again.");
      }
    } catch {
      // Creation error handled gracefully
    } finally {
      setIsCreating(false);
    }
  }

  function handleSelectConversation(conv) {
    if (!conv) return;
    dispatch(setSelectedConversation(conv));
    setIsMobileOpen(false);
  }

  function handleStartEdit(conv, e) {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setEditingConvId(conv._id);
    setEditingTitle(conv?.title?.trim() || "New Chat");
  }

  function handleCancelEdit(e) {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setEditingConvId(null);
    setEditingTitle("");
  }

  async function handleSaveEdit(convId, e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      return;
    }
    setIsSavingEdit(true);
    try {
      const updated = await editConversation(convId, trimmed);
      if (updated && updated._id) {
        dispatch(setConversationTitle(updated));
      } else {
        alert("Could not rename the chat. Please try again.");
        return;
      }
      setEditingConvId(null);
      setEditingTitle("");
    } catch (error) {
      console.error("[Edit-Conversation-Error]", {
        status: error.response?.status,
        message: error.message,
        data: error.response?.data,
      });
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function handleDeleteConversation(convId, e) {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (deletingConvId || !confirm("Delete this chat?")) return;
    setDeletingConvId(convId);
    try {
      const res = await deleteConversation(convId);
      if (res) {
        dispatch(deleteConversationAction(convId));
      } else {
        alert("Could not delete the chat. Please try again.");
      }
    } catch (error) {
      console.error("[Delete-Conversation-Error]", {
        status: error.response?.status,
        message: error.message,
        data: error.response?.data,
      });
    } finally {
      setDeletingConvId(null);
    }
  }

  async function handleLogOut() {
    if (isLoggingOut) return;

    setIsLoggingOut(true);

    try {
      await logout();
      dispatch(setUserData(null));
      dispatch(setConversations([]));
      dispatch(setSelectedConversation(null));
    } catch (error) {
      console.error("[Logout Error]", {
        status: error.response?.status,
        message: error.message,
        data: error.response?.data,
      });
      alert("Could not log out. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  const showAvatar =
    Boolean(userData?.avatar) && failedAvatarUrl !== userData?.avatar;

  const initials = userData?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  const avatar = showAvatar ? (
    <img
      src={userData.avatar}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailedAvatarUrl(userData.avatar)}
      className="w-8 h-8 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden="true"
      className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center bg-accent text-on-accent text-xs font-semibold"
    >
      {initials || <User size={15} />}
    </span>
  );

  return (
    <>
      {/* Mobile backdrop overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden transition-opacity"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile floating toggle trigger when sidebar is closed */}
      {!isMobileOpen && (
        <button
          type="button"
          onClick={() => {
            setIsMobileOpen(true);
            setIsCollapsed(false);
          }}
          aria-label="Open sidebar"
          className="fixed top-3 left-3 z-30 lg:hidden p-2 rounded-full text-ink-muted hover:bg-hover transition-colors cursor-pointer"
        >
          <PanelLeft size={18} />
        </button>
      )}

      {/* Main Sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className={`fixed lg:static inset-y-0 left-0 z-50 h-dvh shrink-0 bg-sidebar flex flex-col justify-between transition-all duration-200 ease-in-out select-none
                    ${isMobileOpen ? "translate-x-0 w-[270px]" : "-translate-x-full invisible lg:translate-x-0 lg:visible"}
                    ${isCollapsed ? "lg:w-[68px]" : "lg:w-[260px]"}
                `}
      >
        {/* Header Section */}
        <div className="flex flex-col shrink-0">
          <div className="h-14 pl-4 pr-2.5 flex items-center justify-between">
            {isCollapsed ? (
              <button
                type="button"
                onClick={() => setIsCollapsed(false)}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="hidden lg:flex w-10 h-10 mx-auto items-center justify-center rounded-full text-ink-muted hover:bg-hover transition-colors cursor-pointer"
              >
                <PanelLeftOpen size={18} />
              </button>
            ) : (
              <>
                <span className="flex items-center gap-2 min-w-0 text-base font-semibold tracking-tight">
                  <Logo />
                  <span className="truncate">Choreograph AI</span>
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  {/* Desktop collapse button */}
                  <button
                    type="button"
                    onClick={() => setIsCollapsed(true)}
                    title="Collapse sidebar"
                    aria-label="Collapse sidebar"
                    className="hidden lg:flex w-7 h-7 items-center justify-center rounded-full text-ink-muted hover:bg-hover transition-colors cursor-pointer"
                  >
                    <PanelLeftClose size={17} />
                  </button>

                  {/* Mobile close button */}
                  <button
                    type="button"
                    onClick={() => setIsMobileOpen(false)}
                    title="Close sidebar"
                    aria-label="Close sidebar"
                    className="flex lg:hidden w-7 h-7 items-center justify-center rounded-full text-ink-muted hover:bg-hover transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* New Chat Action */}
          <div className="p-3">
            {isCollapsed ? (
              <button
                type="button"
                onClick={handleCreateConversation}
                disabled={isCreating}
                title="New chat"
                aria-label="New chat"
                className="w-10 h-10 mx-auto flex items-center justify-center rounded-full bg-accent text-on-accent hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {isCreating ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Plus size={18} />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCreateConversation}
                disabled={isCreating}
                className="w-full flex items-center gap-2 py-2 px-3 text-sm font-semibold bg-accent text-on-accent hover:opacity-90 rounded-full transition-opacity cursor-pointer disabled:opacity-50"
              >
                {isCreating ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Plus size={16} />
                )}
                <span>New Chat</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Section */}
        <div className="flex-1 overflow-y-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-h-0">
          {!isCollapsed && (
            <div className="px-3 pt-2 pb-1.5 text-xs font-medium text-ink-muted">
              Recent chats
            </div>
          )}

          <nav
            className="flex flex-col gap-0.5"
            aria-label="Recent conversations"
          >
            {safeConversations.length === 0
              ? !isCollapsed && (
                  <p className="px-3 text-[13px] text-ink-muted">
                    No chats yet
                  </p>
                )
              : safeConversations.map((conv) => {
                  const isActive = selectedConversation?._id === conv?._id;
                  const title = conv?.title?.trim() || "New Chat";

                  if (isCollapsed) {
                    return (
                      <button
                        key={conv._id}
                        type="button"
                        onClick={() => handleSelectConversation(conv)}
                        title={title}
                        aria-label={title}
                        aria-current={isActive ? "page" : undefined}
                        className={`w-10 h-10 mx-auto flex items-center justify-center rounded-full transition-colors cursor-pointer
                                                ${
                                                  isActive
                                                    ? "bg-raised text-ink"
                                                    : "text-ink-muted hover:bg-hover"
                                                }`}
                      >
                        <MessageSquare size={16} />
                      </button>
                    );
                  }

                  const isEditing = editingConvId === conv._id;
                  const isDeleting = deletingConvId === conv._id;

                  return (
                    <div
                      key={conv._id}
                      className={`group relative flex items-center justify-between w-full rounded-full transition-colors ${
                        isActive
                          ? "bg-raised text-ink font-semibold"
                          : "text-ink-soft hover:bg-hover"
                      }`}
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => handleSaveEdit(conv._id, e)}
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1.5 w-full p-1.5 min-w-0"
                        >
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                handleCancelEdit(e);
                              }
                            }}
                            disabled={isSavingEdit}
                            autoFocus
                            className="flex-1 min-w-0 bg-surface text-base lg:text-[13px] px-3 py-1 rounded-full"
                          />
                          <button
                            type="submit"
                            disabled={isSavingEdit || !editingTitle.trim()}
                            title="Save title"
                            aria-label="Save title"
                            className="p-1 rounded-full text-accent-ink hover:bg-hover transition-colors disabled:opacity-40 cursor-pointer"
                          >
                            {isSavingEdit ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Check size={13} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            disabled={isSavingEdit}
                            title="Cancel"
                            aria-label="Cancel"
                            className="p-1 rounded-full text-ink-muted hover:bg-hover transition-colors cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSelectConversation(conv)}
                            title={title}
                            aria-current={isActive ? "page" : undefined}
                            className="min-w-0 flex-1 flex items-center gap-2 px-3 py-2 text-left text-sm cursor-pointer rounded-full"
                          >
                            {isActive && (
                              <span className="w-2 h-2 shrink-0 rounded-full bg-marker" />
                            )}
                            <span className="truncate">{title}</span>
                          </button>

                          <div className="hidden group-hover:flex group-focus-within:flex pointer-coarse:flex items-center gap-0.5 pr-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleStartEdit(conv, e)}
                              title="Edit title"
                              aria-label="Edit title"
                              className="w-6 h-6 flex items-center justify-center rounded-full text-ink-muted hover:bg-hover transition-colors cursor-pointer"
                            >
                              <Pencil size={13} />
                            </button>

                            <button
                              type="button"
                              onClick={(e) =>
                                handleDeleteConversation(conv._id, e)
                              }
                              disabled={isDeleting}
                              title="Delete conversation"
                              aria-label="Delete conversation"
                              className="w-6 h-6 flex items-center justify-center rounded-full text-ink-muted hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer disabled:opacity-40"
                            >
                              {isDeleting ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Trash2 size={13} />
                              )}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
          </nav>
        </div>

        {/* Footer Section */}
        <div className="shrink-0 p-2.5">
          {userData ? (
            isCollapsed ? (
              <div className="flex flex-col items-center gap-2 py-1">
                <button
                  type="button"
                  onClick={() => setShowBilling(true)}
                  title="View usage & billing"
                  aria-label="View usage & billing"
                  className="rounded-full cursor-pointer"
                >
                  {avatar}
                </button>

                <button
                  type="button"
                  onClick={handleLogOut}
                  disabled={isLoggingOut}
                  title="Log out"
                  aria-label="Log out"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <ThemeSwitch />

                <div className="flex items-center gap-1">
                  {/* Account / Billing */}
                  <button
                    type="button"
                    onClick={() => setShowBilling(true)}
                    title="View usage & billing"
                    className="flex-1 min-w-0 flex items-center gap-2.5 p-2 rounded-full text-left hover:bg-hover transition-colors cursor-pointer"
                  >
                    {avatar}

                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-tight truncate">
                        {userData.name || "User"}
                      </span>
                      <span className="block text-xs text-ink-muted mt-0.5 truncate">
                        {plan.name} plan, {credits} credits
                      </span>
                    </span>
                  </button>

                  {/* Logout */}
                  <button
                    type="button"
                    onClick={handleLogOut}
                    disabled={isLoggingOut}
                    title={isLoggingOut ? "Logging out..." : "Log out"}
                    aria-label="Log out"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isLoggingOut ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <LogOut size={15} />
                    )}
                  </button>
                </div>
              </div>
            )
          ) : isCollapsed ? (
            <div className="flex justify-center py-1">
              <Link
                to="/login"
                title="Sign in"
                aria-label="Sign in"
                className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-hover transition-colors"
              >
                <User size={16} />
              </Link>
            </div>
          ) : (
            <Link
              to="/login"
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-raised hover:bg-fill text-sm font-semibold transition-colors"
            >
              Sign in
            </Link>
          )}
        </div>
      </aside>

      <BillingModal open={showBilling} onClose={() => setShowBilling(false)} />
    </>
  );
}
