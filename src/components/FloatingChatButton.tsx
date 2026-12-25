import React, { useState, useEffect } from 'react';
import { MessageSquare, Bot, X } from 'lucide-react';
import { ChatPustakaHub } from './ChatPustakaHub';
import { User } from '../types';
import { db } from '../services/db';

interface FloatingChatButtonProps {
  currentUser?: User | null;
  isPublic?: boolean;
}

export const FloatingChatButton: React.FC<FloatingChatButtonProps> = ({
  currentUser,
  isPublic = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const sessionId = currentUser
    ? `USER-${currentUser.id}`
    : localStorage.getItem('siperpus_guest_chat_session') || '';

  useEffect(() => {
    const checkUnread = () => {
      if (sessionId) {
        const count = db.getUnreadChatCountForSession(sessionId);
        setUnreadCount(count);
      }
    };

    checkUnread();
    const unsubscribe = db.subscribe(checkUnread);
    return () => unsubscribe();
  }, [sessionId]);

  return (
    <>
      {/* Floating Button: Kecil & adaptif di atas Bottom Nav pada layar HP/Tablet */}
      <div
        id="floating-chat-button"
        className={`${isPublic ? 'floating-action-bottom-portal' : 'floating-action-bottom'} fixed right-[max(0.75rem,env(safe-area-inset-right))] lg:right-4 z-40 flex items-center justify-center no-print`}
      >
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Chat Admin & AI"
          title="Chat Admin & AI"
          className={`relative group flex items-center justify-center rounded-full shadow-lg transition-all duration-200 active:scale-95 cursor-pointer opacity-90 hover:opacity-100 ${
            isOpen
              ? 'w-9 h-9 sm:w-10 sm:h-10 bg-slate-800 text-white hover:bg-slate-700 ring-1 ring-white/20'
              : 'w-9 h-9 sm:w-10 sm:h-10 bg-gradient-to-tr from-blue-700 via-indigo-600 to-cyan-600 text-white hover:scale-105 hover:shadow-blue-500/40 ring-1 ring-white/40'
          }`}
        >
          {isOpen ? (
            <X className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          ) : (
            <div className="relative flex items-center justify-center">
              <Bot className="w-[18px] h-[18px] sm:w-5 sm:h-5 text-white" />
              <div className="absolute -bottom-1 -right-1 bg-amber-400 text-blue-900 rounded-full p-[2px] shadow-xs">
                <MessageSquare className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
              </div>
            </div>
          )}

          {/* Unread count badge */}
          {!isOpen && unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-rose-600 text-white font-extrabold text-[9px] rounded-full shadow-sm border border-white flex items-center justify-center font-mono">
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* Floating Chat Modal (Bottom Sheet on phones, Floating Panel on sm+) */}
      {isOpen && (
        <div className={`floating-chat-panel-pos fixed inset-0 sm:inset-auto sm:bottom-[120px] ${isPublic ? 'xl:bottom-16' : 'lg:bottom-16'} sm:right-[max(0.75rem,env(safe-area-inset-right))] lg:right-4 z-50 flex items-end justify-center sm:block p-0`}>
          {/* Backdrop for mobile */}
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs sm:hidden z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="relative z-50 w-full sm:w-[460px] animate-in fade-in zoom-in-95 duration-200">
            <ChatPustakaHub
              currentUser={currentUser}
              isPublic={isPublic}
              isModal={true}
              onClose={() => setIsOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  );
};
