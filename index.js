import { characters, this_chid, getRequestHeaders } from '../../../../script.js';
import { selected_group } from '../../../group-chats.js';
import { Popup, POPUP_TYPE, POPUP_RESULT } from '../../../popup.js';
import { copyText } from '../../../utils.js';

const MODULE_NAME = 'chat-log-preview';
const BUTTON_CLASS = 'chat_log_preview_btn';
const BUTTON_HTML = `<div title="Preview chat log as plain text" class="${BUTTON_CLASS} opacity50p hoverglow fa-solid fa-eye" data-i18n="[title]Preview chat log as plain text"></div>`;

/**
 * Injects the preview button into a select_chat_block_wrapper if not already present.
 * @param {JQuery} $wrapper
 */
function addButtonToWrapper($wrapper) {
    const $btnGroup = $wrapper.find('.exportRawChatButton').parent();
    if ($btnGroup.length && !$btnGroup.find(`.${BUTTON_CLASS}`).length) {
        $btnGroup.prepend(BUTTON_HTML);
    }
}

/** Injects the preview button into all currently rendered chat list entries. */
function addButtonToAllEntries() {
    $('#select_chat_div .select_chat_block_wrapper').each(function () {
        addButtonToWrapper($(this));
    });
}

/**
 * Fetches the chat log via the existing export endpoint and shows it in a popup.
 * @param {string} filename - Chat filename without extension.
 */
async function showChatLogPreview(filename) {
    const body = {
        is_group: !!selected_group,
        avatar_url: characters[this_chid]?.avatar,
        file: `${filename}.jsonl`,
        exportfilename: `${filename}.txt`,
        format: 'txt',
    };

    let text;
    try {
        const response = await fetch('/api/chats/export', {
            method: 'POST',
            body: JSON.stringify(body),
            headers: getRequestHeaders(),
        });
        const data = await response.json();
        if (!response.ok) {
            toastr.error(`Could not load chat: ${data.message}`);
            return;
        }
        text = data.result;
    } catch (err) {
        console.error(`[${MODULE_NAME}]`, err);
        toastr.error('Failed to fetch chat log.');
        return;
    }

    if (!text) {
        toastr.warning('Chat log is empty.');
        return;
    }

    const $textarea = $('<textarea readonly>')
        .addClass('text_pole chat-log-preview-textarea')
        .val(text);

    await new Popup($textarea[0], POPUP_TYPE.TEXT, null, {
        okButton: 'Copy All',
        cancelButton: 'Close',
        wide: true,
        large: true,
        leftAlign: true,
        onClosing: async (p) => {
            if (p.result === POPUP_RESULT.AFFIRMATIVE) {
                try {
                    await copyText(text);
                } catch {
                    // Clipboard API needs a live user-gesture context, which is
                    // lost by the time an async onClosing fires in Firefox.
                    // Fall back to selecting the textarea and execCommand.
                    const ta = $textarea[0];
                    ta.select();
                    document.execCommand('copy');
                    ta.setSelectionRange(0, 0);
                }
                toastr.info('Copied!', '', { timeOut: 2000 });
                return false; // keep popup open after copying
            }
            return true; // allow close for Cancel
        },
    }).show();
}

jQuery(async () => {
    // Patch the template so every cloned entry already has the button.
    addButtonToWrapper($('#past_chat_template .select_chat_block_wrapper'));

    // Handle any entries already in the DOM.
    addButtonToAllEntries();

    // Watch for entries appended when the list is (re)populated.
    const chatListEl = document.getElementById('select_chat_div');
    if (chatListEl) {
        new MutationObserver(addButtonToAllEntries).observe(chatListEl, { childList: true });
    }

    // Delegated click — works for all present and future buttons.
    $(document).on('click', `.${BUTTON_CLASS}`, async function (e) {
        e.stopPropagation();
        const filename = $(this)
            .closest('.select_chat_block_wrapper')
            .find('.select_chat_block_filename')
            .text();
        if (!filename) return;
        await showChatLogPreview(filename);
    });
});
