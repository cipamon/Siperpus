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
    const interval = setInterval(checkUnread, 3000);
    return () => clearInterval(interval);
  }, [sessionId]);

  return (
    <>
      {/* Floating Button: Diposisikan di atas Bottom Nav pada layar HP/Tablet */}
      <div
        id="floating-chat-button"
        className="fixed bottom-[74px] lg:bottom-6 right-3.5 sm:right-6 z-40 flex items-center justify-center no-print"
      >
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Chat Admin & AI"
          title="Chat Admin & AI"
          className={`relative group flex items-center justify-center rounded-full shadow-xl transition-all duration-200 active:scale-95 cursor-pointer ${
            isOpen
              ? 'w-11 h-11 sm:w-12 sm:h-12 bg-slate-800 text-white hover:bg-slate-700'
              : 'w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-tr from-blue-700 via-indigo-600 to-cyan-600 text-white hover:scale-105 hover:shadow-blue-500/40 ring-2 ring-white/40'
          }`}
        >
          {isOpen ? (
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          ) : (
            <div className="relative flex items-center justify-center">
              <Bot className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
              <div className="absolute -bottom-1 -right-1 bg-amber-400 text-blue-900 rounded-full p-0.5 shadow-xs">
                <MessageSquare className="w-3 h-3" />
              </div>
            </div>
          )}

          {/* Unread count badge */}
          {!isOpen && unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-rose-600 text-white font-extrabold text-[10px] rounded-full shadow-md border-2 border-white flex items-center justify-center font-mono">
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* Floating Chat Modal (Bottom Sheet on phones, Floating Panel on sm+) */}
      {isOpen && (
        <div className="fixed inset-0 sm:inset-auto sm:bottom-24 sm:right-6 z-50 flex items-end justify-center sm:block p-0 sm:p-0">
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
