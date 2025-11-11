// ============================================================================
// 定数定義
// ============================================================================

const CONSTANTS = {
  MAX_UNREAD_THREADS: 50,
  MAX_TASKS_PER_LIST: 50,
  MAX_TASKS_FOR_CALENDAR: 100,
  DEFAULT_FOLDER_COLOR: '#667eea',
  DEFAULT_ICON: 'link',
  SNIPPET_LENGTH: 100
};

// ============================================================================
// ヘルパー関数
// ============================================================================

/**
 * エラーレスポンスを生成する
 * @param {string} errorMessage - エラーメッセージ
 * @param {Object} additionalData - 追加データ
 * @return {Object} エラーレスポンスオブジェクト
 */
function createErrorResponse(errorMessage, additionalData) {
  const response = {
    success: false,
    error: errorMessage
  };
  if (additionalData) {
    Object.assign(response, additionalData);
  }
  return response;
}

/**
 * 成功レスポンスを生成する
 * @param {Object} data - レスポンスデータ
 * @return {Object} 成功レスポンスオブジェクト
 */
function createSuccessResponse(data) {
  const response = {
    success: true
  };
  if (data) {
    for (var key in data) {
      if (data.hasOwnProperty(key)) {
        response[key] = data[key];
      }
    }
  }
  return response;
}

/**
 * メールアドレス文字列から表示名を抽出する
 * @param {string} emailString - "名前 <email@example.com>" 形式の文字列
 * @return {string} 表示名またはメールアドレス
 */
function extractDisplayName(emailString) {
  if (!emailString) {
    return '送信者不明';
  }
  
  try {
    // "名前 <email@example.com>" 形式を解析
    const nameMatch = emailString.match(/^"?([^"<]+)"?\s*</);
    if (nameMatch) {
      return nameMatch[1].trim();
    }
    
    // メールアドレスのみの場合
    if (emailString.indexOf('<') === -1) {
      return emailString.trim();
    }
    
    // <email@example.com> 形式からメールアドレスを抽出
    const emailMatch = emailString.match(/<([^>]+)>/);
    if (emailMatch) {
      return emailMatch[1];
    }
    
    return emailString.trim();
  } catch (e) {
    Logger.log('Error extracting display name: ' + e.toString());
    return '送信者不明';
  }
}

/**
 * メールアドレス文字列からメールアドレスのみを抽出する
 * @param {string} emailString - "名前 <email@example.com>" 形式の文字列
 * @return {string} メールアドレス
 */
function extractEmailAddress(emailString) {
  if (!emailString) {
    return '';
  }
  
  try {
    const emailMatch = emailString.match(/<([^>]+)>/);
    if (emailMatch) {
      return emailMatch[1];
    }
    return emailString.trim();
  } catch (e) {
    Logger.log('Error extracting email address: ' + e.toString());
    return '';
  }
}

/**
 * URLからファビコンURLを生成する
 * @param {string} url - URL文字列
 * @return {string} ファビコンURL
 */
function generateFaviconUrl(url) {
  try {
    const urlObj = new URL(url);
    return 'https://www.google.com/s2/favicons?domain=' + urlObj.hostname + '&sz=32';
  } catch (e) {
    Logger.log('Error generating favicon URL: ' + e.toString());
    return '';
  }
}

/**
 * 日付をYYYY-MM-DD形式の文字列に変換する
 * @param {Date} date - 日付オブジェクト
 * @return {string} YYYY-MM-DD形式の文字列
 */
function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

/**
 * 循環参照をチェックする
 * @param {Array} folders - フォルダ配列
 * @param {string} folderId - チェック対象のフォルダID
 * @param {string} parentFolderId - 設定しようとしている親フォルダID
 * @return {boolean} 循環参照が発生する場合true
 */
function checkCircularReference(folders, folderId, parentFolderId) {
  if (!parentFolderId || parentFolderId === folderId) {
    return parentFolderId === folderId;
  }
  
  let currentParentId = parentFolderId;
  let depth = 0;
  const maxDepth = 10; // 無限ループ防止
  
  while (currentParentId && depth < maxDepth) {
    if (currentParentId === folderId) {
      return true;
    }
    const parentFolder = folders.find(f => f.id === currentParentId);
    currentParentId = parentFolder ? parentFolder.parentFolderId : null;
    depth++;
  }
  
  return false;
}

/**
 * CSSカラーコードを検証する
 * @param {string} color - 検証するカラーコード
 * @return {string|null} 検証済みのカラーコード、無効な場合はnull
 */
function validateColorCode(color) {
  if (!color || typeof color !== 'string') {
    return null;
  }
  
  // #RRGGBB形式（6桁の16進数）のみ許可
  const colorRegex = /^#[0-9a-fA-F]{6}$/;
  if (colorRegex.test(color.trim())) {
    return color.trim();
  }
  
  return null;
}

// ============================================================================
// メイン関数
// ============================================================================

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('NexusHub - 統合ワークスペースポータル')
    .setFaviconUrl('https://img.icons8.com/fluency/96/hub.png');
}

function getUserInfo() {
  try {
    const user = Session.getActiveUser();
    const email = user.getEmail();
    
    return createSuccessResponse({
      email: email,
      name: email
    });
  } catch (error) {
    Logger.log('Error fetching user info: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('ユーザー情報の取得に失敗しました', {
      email: '',
      name: ''
    });
  }
}

function getGmailData() {
  try {
    // 未読スレッドを検索（最大500件まで取得可能）
    // GmailApp.search(query, start, max) の形式
    let unreadThreadsForCount = [];
    try {
      unreadThreadsForCount = GmailApp.search('is:unread in:inbox', 0, 500);
    } catch (searchError) {
      Logger.log('Error searching unread threads: ' + searchError.toString());
      // 検索に失敗した場合は空配列を返す
      unreadThreadsForCount = [];
    }
    
    const unreadCount = unreadThreadsForCount.length;
    
    // 表示用に最新の未読スレッドを取得（最大50件）
    const unreadThreads = unreadThreadsForCount.slice(0, CONSTANTS.MAX_UNREAD_THREADS);
    const latestEmails = [];
    let failedThreadsCount = 0;

    if (unreadThreads.length > 0) {
      const threadsToShow = unreadThreads.slice(0, CONSTANTS.MAX_UNREAD_THREADS);

      for (let i = 0; i < threadsToShow.length; i++) {
        try {
          const thread = threadsToShow[i];
          const messages = thread.getMessages();

          if (!messages || messages.length === 0) {
            Logger.log('Warning: Thread has no messages, skipping. Thread ID: ' + thread.getId());
            failedThreadsCount++;
            continue;
          }

          const latestMessage = messages[messages.length - 1];
          const threadId = thread.getId();

          // 送信者名を取得
          let fromName = '送信者不明';
          try {
            fromName = extractDisplayName(latestMessage.getFrom());
          } catch (e) {
            Logger.log('Error getting sender for thread: ' + threadId + ', Error: ' + e.toString());
          }

          // スニペットを取得
          let snippet = '本文を取得できませんでした';
          try {
            const body = latestMessage.getPlainBody();
            snippet = body.substring(0, CONSTANTS.SNIPPET_LENGTH).replace(/\n/g, ' ').trim();
            if (body.length > CONSTANTS.SNIPPET_LENGTH) {
              snippet += '...';
            }
          } catch (e) {
            Logger.log('Error getting body for thread: ' + threadId + ', Error: ' + e.toString());
          }

          // 件名を取得
          let subject = '(件名なし)';
          try {
            subject = thread.getFirstMessageSubject() || '(件名なし)';
          } catch (e) {
            Logger.log('Error getting subject for thread: ' + threadId + ', Error: ' + e.toString());
          }

          // 日付を取得
          let date = new Date().getTime();
          try {
            date = latestMessage.getDate().getTime();
          } catch (e) {
            Logger.log('Error getting date for thread: ' + threadId + ', Error: ' + e.toString());
          }

          latestEmails.push({
            subject: subject,
            from: fromName,
            date: date,
            snippet: snippet,
            isUnread: true,
            messageCount: messages.length,
            threadId: threadId
          });
        } catch (threadError) {
          failedThreadsCount++;
          Logger.log('Error processing thread at index ' + i + ': ' + threadError.toString());
        }
      }
    }

    if (failedThreadsCount > 0) {
      Logger.log('Warning: Failed to process ' + failedThreadsCount + ' out of ' + unreadThreads.length + ' threads');
    }

    return createSuccessResponse({
      unreadCount: unreadCount,
      latestEmails: latestEmails,
      showingUnreadOnly: unreadCount > 0,
      failedThreadsCount: failedThreadsCount
    });

  } catch (error) {
    Logger.log('Error fetching Gmail data: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('Gmailデータの取得に失敗しました: ' + error.toString(), {
      unreadCount: 0,
      latestEmails: [],
      showingUnreadOnly: false
    });
  }
}

function markThreadAsRead(threadId) {
  try {
    if (!threadId || typeof threadId !== 'string') {
      return createErrorResponse('スレッドIDが指定されていません');
    }

    const thread = GmailApp.getThreadById(threadId);
    if (!thread) {
      return createErrorResponse('スレッドが見つかりません');
    }

    thread.markRead();

    return createSuccessResponse({
      message: 'メールを既読にしました'
    });
  } catch (error) {
    Logger.log('Error marking thread as read: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('既読マークに失敗しました: ' + error.toString());
  }
}

function getEmailThread(threadId) {
  try {
    if (!threadId || typeof threadId !== 'string') {
      return createErrorResponse('スレッドIDが指定されていません');
    }

    const thread = GmailApp.getThreadById(threadId);
    if (!thread) {
      return createErrorResponse('スレッドが見つかりません');
    }

    const messages = thread.getMessages();
    if (!messages || messages.length === 0) {
      return createErrorResponse('メッセージが見つかりません');
    }

    const emailMessages = [];
    let failedMessagesCount = 0;

    for (let i = 0; i < messages.length; i++) {
      try {
        const message = messages[i];

        // 添付ファイルを取得
        let attachments = [];
        try {
          attachments = message.getAttachments().map(function(attachment) {
            try {
              return {
                name: attachment.getName(),
                size: attachment.getSize(),
                contentType: attachment.getContentType()
              };
            } catch (e) {
              Logger.log('Error processing attachment: ' + e.toString());
              return {
                name: '添付ファイル',
                size: 0,
                contentType: 'unknown'
              };
            }
          });
        } catch (e) {
          Logger.log('Error getting attachments for message: ' + e.toString());
          attachments = [];
        }

        // 送信者情報を取得
        let fromDisplay = '送信者不明';
        try {
          fromDisplay = extractDisplayName(message.getFrom());
        } catch (e) {
          Logger.log('Error getting sender: ' + e.toString());
        }

        // 受信者情報を取得
        let toDisplay = '受信者不明';
        try {
          toDisplay = extractDisplayName(message.getTo());
        } catch (e) {
          Logger.log('Error getting recipient: ' + e.toString());
        }

        // 返信先を取得
        let replyTo = '';
        try {
          replyTo = extractEmailAddress(message.getFrom());
        } catch (e) {
          Logger.log('Error getting reply-to: ' + e.toString());
          replyTo = fromDisplay;
        }

        // 件名を取得
        let subject = '(件名なし)';
        try {
          subject = message.getSubject() || '(件名なし)';
        } catch (e) {
          Logger.log('Error getting subject: ' + e.toString());
        }

        // 日付を取得
        let date = new Date().getTime();
        try {
          date = message.getDate().getTime();
        } catch (e) {
          Logger.log('Error getting date: ' + e.toString());
        }

        // 本文を取得
        let body = '本文を取得できませんでした';
        try {
          body = message.getPlainBody();
        } catch (e) {
          Logger.log('Error getting body: ' + e.toString());
        }

        // 未読状態を取得
        let isUnread = false;
        try {
          isUnread = message.isUnread();
        } catch (e) {
          Logger.log('Error getting unread status: ' + e.toString());
        }

        // メッセージIDを取得
        let messageId = 'unknown_' + i;
        try {
          messageId = message.getId();
        } catch (e) {
          Logger.log('Error getting message ID: ' + e.toString());
        }

        emailMessages.push({
          from: fromDisplay,
          to: toDisplay,
          replyTo: replyTo,
          subject: subject,
          date: date,
          body: body,
          isUnread: isUnread,
          messageId: messageId,
          attachments: attachments
        });
      } catch (messageError) {
        failedMessagesCount++;
        Logger.log('Error processing message at index ' + i + ' in thread ' + threadId + ': ' + messageError.toString());
      }
    }

    if (failedMessagesCount > 0) {
      Logger.log('Warning: Failed to process ' + failedMessagesCount + ' out of ' + messages.length + ' messages in thread ' + threadId);
    }

    // メッセージを時系列順に並べ替え（古い順）
    emailMessages.reverse();

    // スレッド件名を取得
    let threadSubject = '(件名なし)';
    try {
      threadSubject = thread.getFirstMessageSubject() || '(件名なし)';
    } catch (e) {
      Logger.log('Error getting thread subject: ' + e.toString());
      if (emailMessages.length > 0) {
        threadSubject = emailMessages[0].subject;
      }
    }

    return createSuccessResponse({
      subject: threadSubject,
      messages: emailMessages,
      threadId: threadId,
      failedMessagesCount: failedMessagesCount
    });

  } catch (error) {
    Logger.log('Error fetching email thread: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('メールスレッドの取得に失敗しました: ' + error.toString());
  }
}

function downloadAttachment(threadId, messageIndex, attachmentIndex) {
  try {
    if (!threadId || typeof threadId !== 'string') {
      return createErrorResponse('スレッドIDが指定されていません');
    }

    if (typeof messageIndex !== 'number' || messageIndex < 0) {
      return createErrorResponse('メッセージインデックスが無効です');
    }

    if (typeof attachmentIndex !== 'number' || attachmentIndex < 0) {
      return createErrorResponse('添付ファイルインデックスが無効です');
    }

    const thread = GmailApp.getThreadById(threadId);
    if (!thread) {
      return createErrorResponse('スレッドが見つかりません');
    }

    const messages = thread.getMessages();
    if (!messages || messages.length === 0) {
      return createErrorResponse('メッセージが見つかりません');
    }

    if (messageIndex >= messages.length) {
      Logger.log('Invalid message index: ' + messageIndex + ', total messages: ' + messages.length);
      return createErrorResponse('メッセージが見つかりません');
    }

    const message = messages[messageIndex];
    const attachments = message.getAttachments();

    if (!attachments || attachmentIndex >= attachments.length) {
      Logger.log('Invalid attachment index: ' + attachmentIndex + ', total attachments: ' + (attachments ? attachments.length : 0));
      return createErrorResponse('添付ファイルが見つかりません');
    }

    const attachment = attachments[attachmentIndex];

    // 添付ファイルをBlobとして取得
    let blob;
    try {
      blob = attachment.copyBlob();
    } catch (e) {
      Logger.log('Error copying attachment blob: ' + e.toString());
      return createErrorResponse('添付ファイルのコピーに失敗しました');
    }

    // Base64エンコード
    let data;
    try {
      data = Utilities.base64Encode(blob.getBytes());
    } catch (e) {
      Logger.log('Error encoding attachment: ' + e.toString());
      return createErrorResponse('添付ファイルのエンコードに失敗しました');
    }

    // ファイル名を取得
    let name = 'attachment';
    try {
      name = attachment.getName() || 'attachment';
    } catch (e) {
      Logger.log('Error getting attachment name: ' + e.toString());
    }

    // コンテンツタイプを取得
    let contentType = 'application/octet-stream';
    try {
      contentType = attachment.getContentType() || 'application/octet-stream';
    } catch (e) {
      Logger.log('Error getting attachment content type: ' + e.toString());
    }

    return createSuccessResponse({
      data: data,
      name: name,
      contentType: contentType
    });

  } catch (error) {
    Logger.log('Error downloading attachment: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('添付ファイルのダウンロードに失敗しました: ' + error.toString());
  }
}

function getTodoTasks() {
  try {
    const taskLists = Tasks.Tasklists.list().items;
    if (!taskLists || taskLists.length === 0) {
      return createSuccessResponse({
        tasks: [],
        taskLists: []
      });
    }
    
    const allTasks = [];
    const listsInfo = [];
    
    for (let i = 0; i < taskLists.length; i++) {
      const taskList = taskLists[i];
      listsInfo.push({
        id: taskList.id,
        title: taskList.title
      });
      
      // ページネーション対応: nextPageTokenが無くなるまでループ
      let pageToken = null;
      let allTasksForList = [];
      
      do {
        const tasksResponse = Tasks.Tasks.list(taskList.id, {
          showCompleted: false,
          maxResults: CONSTANTS.MAX_TASKS_PER_LIST,
          pageToken: pageToken
        });
        
        if (tasksResponse.items && tasksResponse.items.length > 0) {
          allTasksForList = allTasksForList.concat(tasksResponse.items);
        }
        
        pageToken = tasksResponse.nextPageToken || null;
      } while (pageToken);
      
      if (allTasksForList.length === 0) {
        continue;
      }
      
      // 親タスクとサブタスクを分離
      const parentTasks = [];
      const subtasksMap = {};
      
      allTasksForList.forEach(function(task) {
        if (task.parent) {
          // サブタスク
          if (!subtasksMap[task.parent]) {
            subtasksMap[task.parent] = [];
          }
          subtasksMap[task.parent].push({
            id: task.id,
            title: task.title,
            completed: task.status === 'completed'
          });
        } else {
          // 親タスク
          parentTasks.push(task);
        }
      });
      
      // 親タスクを処理
      parentTasks.forEach(function(task) {
        allTasks.push({
          title: task.title,
          notes: task.notes || '',
          due: task.due || null,
          listName: taskList.title,
          id: task.id,
          listId: taskList.id,
          subtasks: subtasksMap[task.id] || []
        });
      });
    }
    
    // 期日順にソート（期日がないものは最後に）
    allTasks.sort(function(a, b) {
      if (!a.due) return 1;
      if (!b.due) return -1;
      return new Date(a.due) - new Date(b.due);
    });
    
    return createSuccessResponse({
      tasks: allTasks,
      taskLists: listsInfo
    });
    
  } catch (error) {
    Logger.log('Error fetching tasks: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('タスクの取得に失敗しました: ' + error.toString(), {
      tasks: [],
      taskLists: []
    });
  }
}

function addTodoTask(title, listId, dueDate, notes) {
  try {
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return createErrorResponse('タスク名が指定されていません');
    }

    const taskLists = Tasks.Tasklists.list().items;
    let targetListId = listId;
    
    if (!targetListId && taskLists && taskLists.length > 0) {
      targetListId = taskLists[0].id;
    }
    
    if (!targetListId) {
      return createErrorResponse('タスクリストが見つかりません');
    }
    
    const task = {
      title: title.trim()
    };
    
    if (dueDate) {
      // クライアント側からUTC形式のISO文字列を受け取るので、そのまま使用
      // Google Tasks APIはRFC 3339形式（ISO 8601のサブセット）を期待
      task.due = dueDate;
    }
    
    if (notes) {
      task.notes = notes;
    }
    
    const createdTask = Tasks.Tasks.insert(task, targetListId);
    
    return createSuccessResponse({
      message: 'タスクを追加しました',
      taskId: createdTask.id
    });
  } catch (error) {
    Logger.log('Error adding task: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('タスクの追加に失敗しました: ' + error.toString());
  }
}

function addSubtask(parentTaskId, listId, title) {
  try {
    if (!parentTaskId || typeof parentTaskId !== 'string') {
      return createErrorResponse('親タスクIDが指定されていません');
    }
    
    if (!listId || typeof listId !== 'string') {
      return createErrorResponse('タスクリストIDが指定されていません');
    }
    
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return createErrorResponse('サブタスク名が指定されていません');
    }
    
    const task = {
      title: title.trim(),
      parent: parentTaskId
    };
    
    Tasks.Tasks.insert(task, listId);
    
    return createSuccessResponse({
      message: 'サブタスクを追加しました'
    });
  } catch (error) {
    Logger.log('Error adding subtask: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('サブタスクの追加に失敗しました: ' + error.toString());
  }
}

function updateTodoTask(taskId, listId, title, dueDate, notes) {
  try {
    if (!taskId || typeof taskId !== 'string') {
      return createErrorResponse('タスクIDが指定されていません');
    }
    
    if (!listId || typeof listId !== 'string') {
      return createErrorResponse('タスクリストIDが指定されていません');
    }
    
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return createErrorResponse('タスク名が指定されていません');
    }
    
    const task = Tasks.Tasks.get(listId, taskId);
    task.title = title.trim();
    
    if (dueDate) {
      task.due = dueDate;
    } else {
      task.due = null;
    }
    
    if (notes !== undefined) {
      task.notes = notes || '';
    }
    
    Tasks.Tasks.update(task, listId, taskId);
    
    return createSuccessResponse({
      message: 'タスクを更新しました'
    });
  } catch (error) {
    Logger.log('Error updating task: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('タスクの更新に失敗しました: ' + error.toString());
  }
}

function completeTodoTask(taskId, listId) {
  try {
    if (!taskId || typeof taskId !== 'string') {
      return createErrorResponse('タスクIDが指定されていません');
    }
    
    if (!listId || typeof listId !== 'string') {
      return createErrorResponse('タスクリストIDが指定されていません');
    }
    
    const task = Tasks.Tasks.get(listId, taskId);
    task.status = 'completed';
    Tasks.Tasks.update(task, listId, taskId);
    
    return createSuccessResponse({
      message: 'タスクを完了しました'
    });
  } catch (error) {
    Logger.log('Error completing task: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('タスクの完了に失敗しました: ' + error.toString());
  }
}

function deleteTodoTask(taskId, listId) {
  try {
    if (!taskId || typeof taskId !== 'string') {
      return createErrorResponse('タスクIDが指定されていません');
    }
    
    if (!listId || typeof listId !== 'string') {
      return createErrorResponse('タスクリストIDが指定されていません');
    }
    
    Tasks.Tasks.remove(listId, taskId);
    
    return createSuccessResponse({
      message: 'タスクを削除しました'
    });
  } catch (error) {
    Logger.log('Error deleting task: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('タスクの削除に失敗しました: ' + error.toString());
  }
}

function getCalendarEvents(dateStr) {
  try {
    if (!dateStr || typeof dateStr !== 'string') {
      return createErrorResponse('日付が指定されていません', {
        events: [],
        date: ''
      });
    }

    const date = new Date(dateStr + 'T00:00:00');
    if (isNaN(date.getTime())) {
      return createErrorResponse('無効な日付形式です', {
        events: [],
        date: dateStr
      });
    }

    const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0);
    const endOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59);
    
    const calendars = CalendarApp.getAllCalendars();
    const allEvents = [];
    
    for (let i = 0; i < calendars.length; i++) {
      const calendar = calendars[i];
      const events = calendar.getEvents(startOfDay, endOfDay);
      
      events.forEach(function(event) {
        allEvents.push({
          id: event.getId(),
          title: event.getTitle(),
          startTime: event.getStartTime().getTime(),
          endTime: event.getEndTime().getTime(),
          location: event.getLocation() || '',
          description: event.getDescription() || '',
          calendarName: calendar.getName(),
          calendarId: calendar.getId(),
          isAllDay: event.isAllDayEvent(),
          canEdit: event.isOwnedByMe() || event.isCreator(),
          isTodo: false
        });
      });
    }
    
    // タスクをイベントとして追加
    try {
      const taskLists = Tasks.Tasklists.list().items;
      if (taskLists && taskLists.length > 0) {
        const targetDateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        
        for (let i = 0; i < taskLists.length; i++) {
          const taskList = taskLists[i];
          
          // ページネーション対応: nextPageTokenが無くなるまでループ
          let pageToken = null;
          let allTasksForList = [];
          
          do {
            const tasksResponse = Tasks.Tasks.list(taskList.id, {
              showCompleted: false,
              maxResults: CONSTANTS.MAX_TASKS_FOR_CALENDAR,
              pageToken: pageToken
            });
            
            if (tasksResponse.items && tasksResponse.items.length > 0) {
              allTasksForList = allTasksForList.concat(tasksResponse.items);
            }
            
            pageToken = tasksResponse.nextPageToken || null;
          } while (pageToken);
          
          if (allTasksForList.length > 0) {
            allTasksForList.forEach(function(task) {
              if (task.due) {
                const taskDueDate = new Date(task.due);
                const taskDateOnly = new Date(taskDueDate.getFullYear(), taskDueDate.getMonth(), taskDueDate.getDate());
                
                if (taskDateOnly.getTime() === targetDateOnly.getTime()) {
                  allEvents.push({
                    id: 'todo_' + task.id,
                    title: '📋 ' + task.title,
                    startTime: taskDateOnly.getTime(),
                    endTime: taskDateOnly.getTime(),
                    location: '',
                    description: task.notes || '',
                    calendarName: 'Todo: ' + taskList.title,
                    calendarId: 'todo',
                    isAllDay: true,
                    canEdit: false,
                    isTodo: true,
                    taskId: task.id,
                    taskListId: taskList.id,
                    taskDue: task.due
                  });
                }
              }
            });
          }
        }
      }
    } catch (todoError) {
      Logger.log('Error fetching todos for calendar: ' + todoError.toString());
    }
    
    // 開始時刻順にソート
    allEvents.sort(function(a, b) {
      return a.startTime - b.startTime;
    });
    
    return createSuccessResponse({
      events: allEvents,
      date: dateStr
    });
    
  } catch (error) {
    Logger.log('Error fetching calendar events: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('カレンダーイベントの取得に失敗しました: ' + error.toString(), {
      events: [],
      date: dateStr || ''
    });
  }
}

function addCalendarEvent(title, startTime, endTime, description, location) {
  try {
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return createErrorResponse('イベントタイトルが指定されていません');
    }

    const calendar = CalendarApp.getDefaultCalendar();
    const start = new Date(startTime);
    const end = new Date(endTime);
    
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return createErrorResponse('無効な日時形式です');
    }
    
    if (start >= end) {
      return createErrorResponse('開始時刻は終了時刻より前である必要があります');
    }
    
    const event = calendar.createEvent(title.trim(), start, end, {
      description: description || '',
      location: location || ''
    });
    
    return createSuccessResponse({
      message: '予定を追加しました',
      eventId: event.getId()
    });
  } catch (error) {
    Logger.log('Error adding calendar event: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('予定の追加に失敗しました: ' + error.toString());
  }
}

function updateCalendarEvent(eventId, title, startTime, endTime, description, location) {
  try {
    if (!eventId || typeof eventId !== 'string') {
      return createErrorResponse('イベントIDが指定されていません');
    }
    
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return createErrorResponse('イベントタイトルが指定されていません');
    }

    const event = CalendarApp.getEventById(eventId);
    
    if (!event) {
      return createErrorResponse('イベントが見つかりません');
    }
    
    const start = new Date(startTime);
    const end = new Date(endTime);
    
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return createErrorResponse('無効な日時形式です');
    }
    
    if (start >= end) {
      return createErrorResponse('開始時刻は終了時刻より前である必要があります');
    }
    
    event.setTitle(title.trim());
    event.setTime(start, end);
    event.setDescription(description || '');
    event.setLocation(location || '');
    
    return createSuccessResponse({
      message: '予定を更新しました'
    });
  } catch (error) {
    Logger.log('Error updating calendar event: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('予定の更新に失敗しました: ' + error.toString());
  }
}

function deleteCalendarEvent(eventId) {
  try {
    if (!eventId || typeof eventId !== 'string') {
      return createErrorResponse('イベントIDが指定されていません');
    }

    const event = CalendarApp.getEventById(eventId);
    
    if (!event) {
      return createErrorResponse('イベントが見つかりません');
    }
    
    event.deleteEvent();
    
    return createSuccessResponse({
      message: '予定を削除しました'
    });
  } catch (error) {
    Logger.log('Error deleting calendar event: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('予定の削除に失敗しました: ' + error.toString());
  }
}

function getMonthEvents(year, month) {
  try {
    if (typeof year !== 'number' || typeof month !== 'number') {
      return createErrorResponse('年または月が無効です', {
        eventDates: {}
      });
    }

    if (month < 1 || month > 12) {
      return createErrorResponse('月は1から12の間である必要があります', {
        eventDates: {}
      });
    }

    const startOfMonth = new Date(year, month - 1, 1, 0, 0, 0);
    const endOfMonth = new Date(year, month, 0, 23, 59, 59);
    
    const calendars = CalendarApp.getAllCalendars();
    const eventDates = {};
    
    for (let i = 0; i < calendars.length; i++) {
      const calendar = calendars[i];
      const events = calendar.getEvents(startOfMonth, endOfMonth);
      
      events.forEach(function(event) {
        const startDate = new Date(event.getStartTime());
        const endDate = new Date(event.getEndTime());
        
        // 開始日から終了日までループして各日付キーにイベントを登録
        const currentDate = new Date(startDate);
        currentDate.setHours(0, 0, 0, 0);
        
        const endDateOnly = new Date(endDate);
        endDateOnly.setHours(0, 0, 0, 0);
        
        while (currentDate <= endDateOnly) {
          // 月の範囲内かチェック
          if (currentDate >= startOfMonth && currentDate <= endOfMonth) {
            const dateKey = formatDateKey(currentDate);
            if (!eventDates[dateKey]) {
              eventDates[dateKey] = 0;
            }
            eventDates[dateKey]++;
          }
          
          // 次の日に進む
          currentDate.setDate(currentDate.getDate() + 1);
        }
      });
    }
    
    // タスクをイベントとして追加
    try {
      const taskLists = Tasks.Tasklists.list().items;
      if (taskLists && taskLists.length > 0) {
        for (let i = 0; i < taskLists.length; i++) {
          const taskList = taskLists[i];
          
          // ページネーション対応: nextPageTokenが無くなるまでループ
          let pageToken = null;
          let allTasksForList = [];
          
          do {
            const tasksResponse = Tasks.Tasks.list(taskList.id, {
              showCompleted: false,
              maxResults: CONSTANTS.MAX_TASKS_FOR_CALENDAR,
              pageToken: pageToken
            });
            
            if (tasksResponse.items && tasksResponse.items.length > 0) {
              allTasksForList = allTasksForList.concat(tasksResponse.items);
            }
            
            pageToken = tasksResponse.nextPageToken || null;
          } while (pageToken);
          
          if (allTasksForList.length > 0) {
            allTasksForList.forEach(function(task) {
              if (task.due) {
                const taskDueDate = new Date(task.due);
                const dateKey = formatDateKey(taskDueDate);
                
                if (taskDueDate >= startOfMonth && taskDueDate <= endOfMonth) {
                  if (!eventDates[dateKey]) {
                    eventDates[dateKey] = 0;
                  }
                  eventDates[dateKey]++;
                }
              }
            });
          }
        }
      }
    } catch (todoError) {
      Logger.log('Error fetching todos for month: ' + todoError.toString());
    }
    
    return createSuccessResponse({
      eventDates: eventDates
    });
    
  } catch (error) {
    Logger.log('Error fetching month events: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('月次イベントの取得に失敗しました: ' + error.toString(), {
      eventDates: {}
    });
  }
}

function getUserLinks() {
  try {
    const userProperties = PropertiesService.getUserProperties();
    const linksJson = userProperties.getProperty('customLinks');
    const foldersJson = userProperties.getProperty('customFolders');
    
    let links = [];
    let folders = [];
    
    try {
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing links JSON: ' + e.toString());
      links = [];
    }
    
    try {
      folders = foldersJson ? JSON.parse(foldersJson) : [];
    } catch (e) {
      Logger.log('Error parsing folders JSON: ' + e.toString());
      folders = [];
    }
    
    return createSuccessResponse({
      links: links,
      folders: folders
    });
  } catch (error) {
    Logger.log('Error fetching user links: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('リンクの取得に失敗しました: ' + error.toString(), {
      links: [],
      folders: []
    });
  }
}

function saveUserLink(title, url, icon, folderId) {
  try {
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return createErrorResponse('リンクタイトルが指定されていません');
    }
    
    if (!url || typeof url !== 'string' || url.trim().length === 0) {
      return createErrorResponse('URLが指定されていません');
    }
    
    // URLの検証
    try {
      new URL(url);
    } catch (e) {
      return createErrorResponse('無効なURL形式です');
    }

    const userProperties = PropertiesService.getUserProperties();
    const linksJson = userProperties.getProperty('customLinks');
    let links = [];
    
    try {
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing links JSON: ' + e.toString());
      links = [];
    }
    
    const faviconUrl = generateFaviconUrl(url);
    
    const newLink = {
      id: Utilities.getUuid(),
      title: title.trim(),
      url: url.trim(),
      icon: icon || CONSTANTS.DEFAULT_ICON,
      faviconUrl: faviconUrl,
      folderId: folderId || null,
      createdAt: new Date().getTime()
    };
    
    links.push(newLink);
    userProperties.setProperty('customLinks', JSON.stringify(links));
    
    return createSuccessResponse({
      message: 'リンクを追加しました',
      link: newLink
    });
  } catch (error) {
    Logger.log('Error saving user link: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('リンクの保存に失敗しました: ' + error.toString());
  }
}

function updateUserLink(linkId, title, url, icon, folderId) {
  try {
    if (!linkId || typeof linkId !== 'string') {
      return createErrorResponse('リンクIDが指定されていません');
    }
    
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return createErrorResponse('リンクタイトルが指定されていません');
    }
    
    if (!url || typeof url !== 'string' || url.trim().length === 0) {
      return createErrorResponse('URLが指定されていません');
    }
    
    // URLの検証
    try {
      new URL(url);
    } catch (e) {
      return createErrorResponse('無効なURL形式です');
    }

    const userProperties = PropertiesService.getUserProperties();
    const linksJson = userProperties.getProperty('customLinks');
    let links = [];
    
    try {
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing links JSON: ' + e.toString());
      return createErrorResponse('リンクデータの解析に失敗しました');
    }
    
    const linkIndex = links.findIndex(link => link.id === linkId);
    if (linkIndex === -1) {
      return createErrorResponse('リンクが見つかりません');
    }
    
    const faviconUrl = generateFaviconUrl(url);
    
    links[linkIndex].title = title.trim();
    links[linkIndex].url = url.trim();
    links[linkIndex].icon = icon || CONSTANTS.DEFAULT_ICON;
    links[linkIndex].faviconUrl = faviconUrl;
    links[linkIndex].folderId = folderId || null;
    links[linkIndex].updatedAt = new Date().getTime();
    
    userProperties.setProperty('customLinks', JSON.stringify(links));
    
    return createSuccessResponse({
      message: 'リンクを更新しました'
    });
  } catch (error) {
    Logger.log('Error updating user link: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('リンクの更新に失敗しました: ' + error.toString());
  }
}

function deleteUserLink(linkId) {
  try {
    if (!linkId || typeof linkId !== 'string') {
      return createErrorResponse('リンクIDが指定されていません');
    }

    const userProperties = PropertiesService.getUserProperties();
    const linksJson = userProperties.getProperty('customLinks');
    let links = [];
    
    try {
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing links JSON: ' + e.toString());
      return createErrorResponse('リンクデータの解析に失敗しました');
    }
    
    const originalLength = links.length;
    links = links.filter(link => link.id !== linkId);
    
    if (links.length === originalLength) {
      return createErrorResponse('リンクが見つかりません');
    }
    
    userProperties.setProperty('customLinks', JSON.stringify(links));
    
    return createSuccessResponse({
      message: 'リンクを削除しました'
    });
  } catch (error) {
    Logger.log('Error deleting user link: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('リンクの削除に失敗しました: ' + error.toString());
  }
}

function saveUserFolder(name, color, parentFolderId) {
  try {
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return createErrorResponse('フォルダ名が指定されていません');
    }

    const userProperties = PropertiesService.getUserProperties();
    const foldersJson = userProperties.getProperty('customFolders');
    let folders = [];
    
    try {
      folders = foldersJson ? JSON.parse(foldersJson) : [];
    } catch (e) {
      Logger.log('Error parsing folders JSON: ' + e.toString());
      folders = [];
    }
    
    // カラーコードの検証
    const validatedColor = validateColorCode(color);
    if (color && !validatedColor) {
      return createErrorResponse('無効なカラーコード形式です。カラーコードは#RRGGBB形式（例：#667eea）である必要があります');
    }
    
    const newFolder = {
      id: Utilities.getUuid(),
      name: name.trim(),
      color: validatedColor || CONSTANTS.DEFAULT_FOLDER_COLOR,
      parentFolderId: parentFolderId || null,
      createdAt: new Date().getTime()
    };
    
    folders.push(newFolder);
    userProperties.setProperty('customFolders', JSON.stringify(folders));
    
    return createSuccessResponse({
      message: 'フォルダを追加しました',
      folder: newFolder
    });
  } catch (error) {
    Logger.log('Error saving user folder: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('フォルダの保存に失敗しました: ' + error.toString());
  }
}

function updateUserFolder(folderId, name, color, parentFolderId) {
  try {
    if (!folderId || typeof folderId !== 'string') {
      return createErrorResponse('フォルダIDが指定されていません');
    }
    
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return createErrorResponse('フォルダ名が指定されていません');
    }

    const userProperties = PropertiesService.getUserProperties();
    const foldersJson = userProperties.getProperty('customFolders');
    let folders = [];
    
    try {
      folders = foldersJson ? JSON.parse(foldersJson) : [];
    } catch (e) {
      Logger.log('Error parsing folders JSON: ' + e.toString());
      return createErrorResponse('フォルダデータの解析に失敗しました');
    }
    
    const folderIndex = folders.findIndex(folder => folder.id === folderId);
    if (folderIndex === -1) {
      return createErrorResponse('フォルダが見つかりません');
    }
    
    // 循環参照をチェック
    if (checkCircularReference(folders, folderId, parentFolderId)) {
      if (parentFolderId === folderId) {
        return createErrorResponse('フォルダを自分自身の中に配置することはできません');
      } else {
        return createErrorResponse('循環参照が発生するため、このフォルダを親として設定できません');
      }
    }
    
    // カラーコードの検証
    const validatedColor = validateColorCode(color);
    if (color && !validatedColor) {
      return createErrorResponse('無効なカラーコード形式です。カラーコードは#RRGGBB形式（例：#667eea）である必要があります');
    }
    
    folders[folderIndex].name = name.trim();
    folders[folderIndex].color = validatedColor || CONSTANTS.DEFAULT_FOLDER_COLOR;
    folders[folderIndex].parentFolderId = parentFolderId || null;
    folders[folderIndex].updatedAt = new Date().getTime();
    
    userProperties.setProperty('customFolders', JSON.stringify(folders));
    
    return createSuccessResponse({
      message: 'フォルダを更新しました'
    });
  } catch (error) {
    Logger.log('Error updating user folder: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('フォルダの更新に失敗しました: ' + error.toString());
  }
}

function deleteUserFolder(folderId) {
  try {
    if (!folderId || typeof folderId !== 'string') {
      return createErrorResponse('フォルダIDが指定されていません');
    }

    const userProperties = PropertiesService.getUserProperties();
    const foldersJson = userProperties.getProperty('customFolders');
    const linksJson = userProperties.getProperty('customLinks');
    
    let folders = [];
    let links = [];
    
    try {
      folders = foldersJson ? JSON.parse(foldersJson) : [];
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing JSON: ' + e.toString());
      return createErrorResponse('データの解析に失敗しました');
    }
    
    // フォルダが存在するか確認
    const folderExists = folders.some(f => f.id === folderId);
    if (!folderExists) {
      return createErrorResponse('フォルダが見つかりません');
    }
    
    // このフォルダ内のリンクを「フォルダなし」に移動
    links = links.map(link => {
      if (link.folderId === folderId) {
        link.folderId = null;
      }
      return link;
    });
    
    // このフォルダの子フォルダの親を削除されたフォルダの親に変更
    const deletedFolder = folders.find(f => f.id === folderId);
    const newParentId = deletedFolder ? deletedFolder.parentFolderId : null;
    
    folders = folders.map(folder => {
      if (folder.parentFolderId === folderId) {
        folder.parentFolderId = newParentId;
      }
      return folder;
    });
    
    folders = folders.filter(folder => folder.id !== folderId);
    
    userProperties.setProperty('customFolders', JSON.stringify(folders));
    userProperties.setProperty('customLinks', JSON.stringify(links));
    
    return createSuccessResponse({
      message: 'フォルダを削除しました'
    });
  } catch (error) {
    Logger.log('Error deleting user folder: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('フォルダの削除に失敗しました: ' + error.toString());
  }
}

// 既存リンクにファビコンを追加する関数（オプション - 一度だけ実行）
function updateExistingLinksWithFavicons() {
  try {
    const userProperties = PropertiesService.getUserProperties();
    const linksJson = userProperties.getProperty('customLinks');
    let links = [];
    
    try {
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing links JSON: ' + e.toString());
      return createErrorResponse('リンクデータの解析に失敗しました');
    }
    
    let updatedCount = 0;
    links = links.map(function(link) {
      if (!link.faviconUrl && link.url) {
        link.faviconUrl = generateFaviconUrl(link.url);
        updatedCount++;
      }
      return link;
    });
    
    userProperties.setProperty('customLinks', JSON.stringify(links));
    
    Logger.log('既存リンクのファビコンを更新しました: ' + updatedCount + '件');
    
    return createSuccessResponse({
      message: '既存リンクのファビコンを更新しました',
      count: updatedCount
    });
  } catch (error) {
    Logger.log('Error updating existing links: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('ファビコンの更新に失敗しました: ' + error.toString());
  }
}

function updateLinkOrder(linkId, newIndex, newFolderId) {
  try {
    if (!linkId || typeof linkId !== 'string') {
      return createErrorResponse('リンクIDが指定されていません');
    }
    
    if (typeof newIndex !== 'number' || newIndex < 0) {
      return createErrorResponse('無効なインデックスです');
    }

    const userProperties = PropertiesService.getUserProperties();
    const linksJson = userProperties.getProperty('customLinks');
    let links = [];
    
    try {
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing links JSON: ' + e.toString());
      return createErrorResponse('リンクデータの解析に失敗しました');
    }
    
    const linkIndex = links.findIndex(link => link.id === linkId);
    if (linkIndex === -1) {
      return createErrorResponse('リンクが見つかりません');
    }
    
    if (newIndex >= links.length) {
      return createErrorResponse('インデックスが範囲外です');
    }
    
    // リンクを配列から取り出す
    const [movedLink] = links.splice(linkIndex, 1);
    
    // フォルダIDを更新
    movedLink.folderId = newFolderId || null;
    movedLink.updatedAt = new Date().getTime();
    
    // 新しい位置に挿入
    links.splice(newIndex, 0, movedLink);
    
    userProperties.setProperty('customLinks', JSON.stringify(links));
    
    return createSuccessResponse({
      message: 'リンクの順序を更新しました'
    });
  } catch (error) {
    Logger.log('Error updating link order: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('リンクの順序更新に失敗しました: ' + error.toString());
  }
}

function updateFolderOrder(folderId, newIndex, newParentFolderId) {
  try {
    if (!folderId || typeof folderId !== 'string') {
      return createErrorResponse('フォルダIDが指定されていません');
    }
    
    if (typeof newIndex !== 'number' || newIndex < 0) {
      return createErrorResponse('無効なインデックスです');
    }

    const userProperties = PropertiesService.getUserProperties();
    const foldersJson = userProperties.getProperty('customFolders');
    let folders = [];
    
    try {
      folders = foldersJson ? JSON.parse(foldersJson) : [];
    } catch (e) {
      Logger.log('Error parsing folders JSON: ' + e.toString());
      return createErrorResponse('フォルダデータの解析に失敗しました');
    }
    
    const folderIndex = folders.findIndex(folder => folder.id === folderId);
    if (folderIndex === -1) {
      return createErrorResponse('フォルダが見つかりません');
    }
    
    if (newIndex >= folders.length) {
      return createErrorResponse('インデックスが範囲外です');
    }
    
    // 循環参照をチェック
    if (checkCircularReference(folders, folderId, newParentFolderId)) {
      if (newParentFolderId === folderId) {
        return createErrorResponse('フォルダを自分自身の中に配置することはできません');
      } else {
        return createErrorResponse('循環参照が発生するため、このフォルダを親として設定できません');
      }
    }
    
    // フォルダを配列から取り出す
    const [movedFolder] = folders.splice(folderIndex, 1);
    
    // 親フォルダIDを更新
    movedFolder.parentFolderId = newParentFolderId || null;
    movedFolder.updatedAt = new Date().getTime();
    
    // 新しい位置に挿入
    folders.splice(newIndex, 0, movedFolder);
    
    userProperties.setProperty('customFolders', JSON.stringify(folders));
    
    return createSuccessResponse({
      message: 'フォルダの順序を更新しました'
    });
  } catch (error) {
    Logger.log('Error updating folder order: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('フォルダの順序更新に失敗しました: ' + error.toString());
  }
}

function moveLink(linkId, direction, folderId) {
  try {
    if (!linkId || typeof linkId !== 'string') {
      return createErrorResponse('リンクIDが指定されていません');
    }
    
    if (!direction || typeof direction !== 'string') {
      return createErrorResponse('移動方向が指定されていません');
    }

    const userProperties = PropertiesService.getUserProperties();
    const linksJson = userProperties.getProperty('customLinks');
    let links = [];
    
    try {
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing links JSON: ' + e.toString());
      return createErrorResponse('リンクデータの解析に失敗しました');
    }
    
    // 同じフォルダ内のリンクのみを取得
    const folderLinks = links.filter(link => (link.folderId || null) === (folderId || null));
    const otherLinks = links.filter(link => (link.folderId || null) !== (folderId || null));
    
    const currentIndex = folderLinks.findIndex(link => link.id === linkId);
    if (currentIndex === -1) {
      return createErrorResponse('リンクが見つかりません');
    }
    
    let newIndex = currentIndex;
    if (direction === 'up' && currentIndex > 0) {
      newIndex = currentIndex - 1;
    } else if (direction === 'down' && currentIndex < folderLinks.length - 1) {
      newIndex = currentIndex + 1;
    } else if (direction === 'top') {
      newIndex = 0;
    } else if (direction === 'bottom') {
      newIndex = folderLinks.length - 1;
    } else {
      return createSuccessResponse({ message: '移動できません' });
    }
    
    // 配列内で要素を移動
    const [movedLink] = folderLinks.splice(currentIndex, 1);
    folderLinks.splice(newIndex, 0, movedLink);
    
    // 更新時刻を記録
    movedLink.updatedAt = new Date().getTime();
    
    // 全リンクを再構築
    const allLinks = [...otherLinks, ...folderLinks];
    
    userProperties.setProperty('customLinks', JSON.stringify(allLinks));
    
    return createSuccessResponse({
      message: 'リンクを移動しました'
    });
  } catch (error) {
    Logger.log('Error moving link: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('リンクの移動に失敗しました: ' + error.toString());
  }
}

function moveFolder(folderId, direction, parentFolderId) {
  try {
    if (!folderId || typeof folderId !== 'string') {
      return createErrorResponse('フォルダIDが指定されていません');
    }
    
    if (!direction || typeof direction !== 'string') {
      return createErrorResponse('移動方向が指定されていません');
    }

    const userProperties = PropertiesService.getUserProperties();
    const foldersJson = userProperties.getProperty('customFolders');
    let folders = [];
    
    try {
      folders = foldersJson ? JSON.parse(foldersJson) : [];
    } catch (e) {
      Logger.log('Error parsing folders JSON: ' + e.toString());
      return createErrorResponse('フォルダデータの解析に失敗しました');
    }
    
    // 同じ親フォルダ内のフォルダのみを取得
    const siblingFolders = folders.filter(folder => (folder.parentFolderId || null) === (parentFolderId || null));
    const otherFolders = folders.filter(folder => (folder.parentFolderId || null) !== (parentFolderId || null));
    
    const currentIndex = siblingFolders.findIndex(folder => folder.id === folderId);
    if (currentIndex === -1) {
      return createErrorResponse('フォルダが見つかりません');
    }
    
    let newIndex = currentIndex;
    if (direction === 'up' && currentIndex > 0) {
      newIndex = currentIndex - 1;
    } else if (direction === 'down' && currentIndex < siblingFolders.length - 1) {
      newIndex = currentIndex + 1;
    } else if (direction === 'top') {
      newIndex = 0;
    } else if (direction === 'bottom') {
      newIndex = siblingFolders.length - 1;
    } else {
      return createSuccessResponse({ message: '移動できません' });
    }
    
    // 配列内で要素を移動
    const [movedFolder] = siblingFolders.splice(currentIndex, 1);
    siblingFolders.splice(newIndex, 0, movedFolder);
    
    // 更新時刻を記録
    movedFolder.updatedAt = new Date().getTime();
    
    // 全フォルダを再構築
    const allFolders = [...otherFolders, ...siblingFolders];
    
    userProperties.setProperty('customFolders', JSON.stringify(allFolders));
    
    return createSuccessResponse({
      message: 'フォルダを移動しました'
    });
  } catch (error) {
    Logger.log('Error moving folder: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('フォルダの移動に失敗しました: ' + error.toString());
  }
}

function moveLinkToFolder(linkId, targetFolderId) {
  try {
    if (!linkId || typeof linkId !== 'string') {
      return createErrorResponse('リンクIDが指定されていません');
    }

    const userProperties = PropertiesService.getUserProperties();
    const linksJson = userProperties.getProperty('customLinks');
    let links = [];
    
    try {
      links = linksJson ? JSON.parse(linksJson) : [];
    } catch (e) {
      Logger.log('Error parsing links JSON: ' + e.toString());
      return createErrorResponse('リンクデータの解析に失敗しました');
    }
    
    const linkIndex = links.findIndex(link => link.id === linkId);
    if (linkIndex === -1) {
      return createErrorResponse('リンクが見つかりません');
    }
    
    links[linkIndex].folderId = targetFolderId || null;
    links[linkIndex].updatedAt = new Date().getTime();
    
    userProperties.setProperty('customLinks', JSON.stringify(links));
    
    return createSuccessResponse({
      message: 'リンクを移動しました'
    });
  } catch (error) {
    Logger.log('Error moving link to folder: ' + error.toString());
    Logger.log('Error stack: ' + (error.stack || 'N/A'));
    return createErrorResponse('リンクの移動に失敗しました: ' + error.toString());
  }
}
