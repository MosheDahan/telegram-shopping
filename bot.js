import { Bot, InlineKeyboard } from 'grammy'
import { db } from './db.js'

const bot = new Bot(process.env.BOT_TOKEN)

function createItemKeyboard(itemId) {
    return new InlineKeyboard()
        .text('✅ קניתי', 'bought:' + itemId)
        .text('➕', 'plus:' + itemId)
        .text('➖', 'minus:' + itemId)
        .text('🗑 מחק', 'delete:' + itemId)
}

bot.command('start', async (ctx) => {
    await ctx.reply(
        'ברוכים הבאים לבוט רשימת הקניות! 🛒\n\n' +
        'הפקודות הזמינות:\n' +
        '/add [מוצר] - הוספת מוצר לרשימה\n' +
        '/list - הצגת רשימת הקניות\n' +
        '/left - כמה מוצרים נשארו לקנות\n' +
        '/clear - מחיקת מוצרים שכבר נקנו'
    )
})

bot.command('add', async (ctx) => {
    const text = ctx.match.trim()
    if (!text) {
        return ctx.reply('כתבו מוצר אחרי הפקודה, למשל: /add חלב או /add 3 ביצים')
    }

    const parts = text.split(' ')
    const firstNumber = Number(parts[0])
    let qty = 1
    let name = text

    if (!isNaN(firstNumber) && firstNumber > 0 && parts.length > 1) {
        qty = Math.floor(firstNumber)
        name = parts.slice(1).join(' ')
    }

    const existing = await db.query(
        'SELECT * FROM items WHERE user_id = $1 AND LOWER(name) = LOWER($2) AND bought = false',
        [ctx.from.id, name]
    )

    if (existing.rows.length > 0) {
        const updated = await db.query(
            'UPDATE items SET qty = qty + $1 WHERE id = $2 RETURNING *',
            [qty, existing.rows[0].id]
        )
        const item = updated.rows[0]
        await ctx.reply(`${item.name} - עודכן ל-×${item.qty} ✅`)
    } else {
        await db.query(
            'INSERT INTO items (user_id, name, qty) VALUES ($1, $2, $3)',
            [ctx.from.id, name, qty]
        )
        await ctx.reply(`${name} (×${qty}) - נוסף 🛒 ✅`)
    }
})

bot.command('list', async (ctx) => {
    const result = await db.query(
        'SELECT * FROM items WHERE user_id = $1 ORDER BY id',
        [ctx.from.id]
    )

    if (result.rows.length === 0) {
        return ctx.reply('אין מוצרים ברשימה 🎉')
    }

    for (const item of result.rows) {
        const icon = item.bought ? '✅' : '⬜'
        await ctx.reply(`${icon} ${item.name} ×${item.qty}`, {
            reply_markup: createItemKeyboard(item.id)
        })
    }
})

bot.command('left', async (ctx) => {
    const result = await db.query(
        'SELECT COUNT(*) FROM items WHERE user_id = $1 AND bought = false',
        [ctx.from.id]
    )
    const count = result.rows[0].count
    await ctx.reply(`נותרו ${count} מוצרים לקנייה`)
})

bot.command('clear', async (ctx) => {
    await db.query(
        'DELETE FROM items WHERE user_id = $1 AND bought = true',
        [ctx.from.id]
    )
    await ctx.reply('כל המוצרים שנקנו נמחקו 🗑️')
})

bot.on('callback_query:data', async (ctx) => {
    const parts = ctx.callbackQuery.data.split(':')
    const action = parts[0]
    const id = parts[1]

    if (action === 'bought') {
        const result = await db.query(
            'UPDATE items SET bought = true WHERE id = $1 AND user_id = $2 RETURNING *',
            [id, ctx.from.id]
        )
        const item = result.rows[0]
        if (item) {
            await ctx.editMessageText(`✅ ${item.name} ×${item.qty}`, {
                reply_markup: createItemKeyboard(item.id)
            })
        }
        await ctx.answerCallbackQuery()
    }

    if (action === 'plus') {
        const result = await db.query(
            'UPDATE items SET qty = qty + 1 WHERE id = $1 AND user_id = $2 RETURNING *',
            [id, ctx.from.id]
        )
        const item = result.rows[0]
        if (item) {
            const icon = item.bought ? '✅' : '⬜'
            const keyboard = createItemKeyboard(item.id)

            await ctx.editMessageText(`${icon} ${item.name} ×${item.qty}`, {
                reply_markup: keyboard
            })
        }
        await ctx.answerCallbackQuery()
    }

    if (action === 'minus') {
        const result = await db.query(
            'UPDATE items SET qty = qty -1 WHERE id = $1 AND user_id = $2 RETURNING *',
            [id, ctx.from.id]
        )
        const item = result.rows[0]
        if (item) {
            if (item.qty <= 0) {
                await db.query(
                    'DELETE FROM items WHERE id = $1 AND user_id = $2',
                    [id, ctx.from.id]
                )
                await ctx.editMessageText('🗑 המוצר נמחק')
            } else {
                const icon = item.bought ? '✅' : '⬜'
                await ctx.editMessageText(`${icon} ${item.name} ×${item.qty}`, {
                    reply_markup: createItemKeyboard(item.id)
                })
            }
        }
        await ctx.answerCallbackQuery()
    }

    if (action === 'delete') {
        await db.query(
            'DELETE FROM items WHERE id = $1 AND user_id = $2',
            [id, ctx.from.id]
        )
        await ctx.editMessageText('🗑 המוצר נמחק')
        await ctx.answerCallbackQuery()
    }
})

bot.start()
console.log('הבוט רץ...')