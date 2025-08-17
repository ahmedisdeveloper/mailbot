const { Client, GatewayIntentBits, Partials, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ChannelType, PermissionsBitField } = require("discord.js");
const config = require("./config.json");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel]
});

const sessions = new Map(); // { userId: channelId }

client.once("ready", () => {
  console.log(`${client.user.tag} جاهز ✅`);
});

// 📩 لما العضو يكتب للبوت في الخاص
client.on("messageCreate", async (message) => {
  if (message.author.bot || message.guild) return;

  const userId = message.author.id;
  const session = sessions.get(userId);

  // لو العضو عنده جلسة جارية
  if (session) {
    const channel = await client.channels.fetch(session).catch(() => null);
    if (channel) {
      channel.send(`📩 **${message.author.tag}:** ${message.content}`);
    }
    return;
  }

  // أول مرة يكلم البوت
  const embed = new EmbedBuilder()
    .setTitle("📨 نظام الدعم")
    .setDescription("من فضلك اختر نوع مشكلتك:")
    .setColor("Blue");

  const menu = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("problem_select")
      .setPlaceholder("اختر نوع المشكلة")
      .addOptions([
        { label: "🛠️ دعم", value: "support" },
        { label: "⚠️ شكوى عن الإدارة", value: "admin_complaint" },
        { label: "🚨 الإبلاغ عن عضو", value: "report_member" }
      ])
  );

  message.author.send({ embeds: [embed], components: [menu] });
});

// 📝 لما يختار نوع المشكلة
client.on("interactionCreate", async (interaction) => {
  if (interaction.isStringSelectMenu() && interaction.customId === "problem_select") {
    const choice = interaction.values[0];
    const user = interaction.user;

    const logChannel = await client.channels.fetch(config.helpChannel);

    const embed = new EmbedBuilder()
      .setTitle("📩 مشكلة جديدة")
      .setDescription(`👤 العضو: ${user.tag}\n🆔 ${user.id}\nنوع المشكلة: **${choice}**`)
      .setColor("Orange");

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`accept_${user.id}`)
        .setLabel("قبول المشكلة")
        .setStyle(ButtonStyle.Success)
    );

    logChannel.send({ embeds: [embed], components: [row] });

    await interaction.reply({ content: "✅ تم إرسال مشكلتك لفريق الدعم، الرجاء الانتظار.", ephemeral: true });
  }

  // ✅ لما الأدمن يقبل المشكلة
  if (interaction.isButton() && interaction.customId.startsWith("accept_")) {
    const userId = interaction.customId.split("_")[1];
    const guild = interaction.guild;

    const member = await client.users.fetch(userId);

    const channel = await guild.channels.create({
      name: `support-${member.username}`,
      type: ChannelType.GuildText,
      parent: config.helpCategory,
      permissionOverwrites: [
        { id: guild.id, deny: [PermissionsBitField.Flags.ViewChannel] },
        { id: interaction.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] }
      ]
    });

    sessions.set(userId, channel.id);

    await channel.send(`📩 تم فتح محادثة مع **${member.tag}**\nكل رسائله هتوصل هنا.`);
    await member.send(`✅ تم قبول مشكلتك، تقدر تكتب هنا وسيتم الرد عليك.`);

    await interaction.reply({ content: `✅ تم فتح قناة ${channel}`, ephemeral: true });
  }
});

// 🔒 أمر لقفل المحادثة
client.on("messageCreate", async (message) => {
  if (!message.guild || message.author.bot) return;
  if (!message.content.startsWith("!close")) return;

  if (message.channel.name.startsWith("support-")) {
    const userId = [...sessions.entries()].find(([k, v]) => v === message.channel.id)?.[0];
    if (userId) {
      const user = await client.users.fetch(userId).catch(() => null);
      if (user) user.send("🔒 تم إغلاق المحادثة.");
      sessions.delete(userId);
    }
    message.channel.delete();
  }
});

// 🔁 رسائل الأدمن تروح للعضو بشكل Embed
client.on("messageCreate", async (message) => {
  if (!message.guild || message.author.bot) return;
  if (!message.channel.name.startsWith("support-")) return;

  const userId = [...sessions.entries()].find(([k, v]) => v === message.channel.id)?.[0];
  if (userId) {
    const user = await client.users.fetch(userId).catch(() => null);
    if (user) {
      const embed = new EmbedBuilder()
        .setColor("Red")
        .setAuthor({ name: message.author.tag, iconURL: message.author.displayAvatarURL() })
        .setDescription(message.content)
        .setFooter({ text: "فريق الدعم" })
        .setTimestamp();

      user.send({ embeds: [embed] }).catch(() => null);
    }
  }
});


client.login(config.token);
