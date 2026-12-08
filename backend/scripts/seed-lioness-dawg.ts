import dotenv from 'dotenv';
dotenv.config();

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const passcode = 'faith';
  const title = 'Lioness Dawg';
  const objectKey = 'local:uploads/Lioness_Dawg_2.epub';

  console.log('Seeding ebook for passcode:', passcode);

  let accessCode = await prisma.accessCode.findFirst({
    where: { code: { equals: passcode, mode: 'insensitive' } },
  });

  if (!accessCode) {
    accessCode = await prisma.accessCode.create({
      data: {
        code: passcode,
        isActive: true,
      },
    });
    console.log('Created AccessCode:', accessCode);
  } else {
    accessCode = await prisma.accessCode.update({
      where: { id: accessCode.id },
      data: { isActive: true, expiresAt: null },
    });
    console.log('Updated AccessCode:', accessCode);
  }

  const contentSet = await prisma.contentSet.upsert({
    where: { accessCodeId: accessCode.id },
    update: {
      title,
      type: 'DIGITAL_BOOK',
    },
    create: {
      title,
      type: 'DIGITAL_BOOK',
      accessCodeId: accessCode.id,
    },
  });
  console.log('Upserted ContentSet:', contentSet);

  await prisma.media.deleteMany({
    where: { contentSetId: contentSet.id },
  });

  const media = await prisma.media.create({
    data: {
      title,
      type: 'DOCUMENT',
      source: 'R2',
      objectKey,
      contentSetId: contentSet.id,
    },
  });

  console.log('Created Media:', media);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
