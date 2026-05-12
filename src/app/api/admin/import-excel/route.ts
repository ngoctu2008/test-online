import { NextRequest, NextResponse } from 'next/server';
import * as xlsx from 'xlsx';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const quizId = formData.get('quiz_id') as string | null;

    if (!file || !quizId) {
      return NextResponse.json(
        { error: 'File and quiz_id are required' },
        { status: 400 }
      );
    }

    // Verify user is admin (in a real app, extract JWT from headers and verify role via Supabase)
    // For this example, we assume middleware or caller has already verified admin rights,
    // or we can just proceed since this is an admin route.

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Parse Excel file
    const workbook = xlsx.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    // Expected Columns: Content, Type, Option 1, Option 2, Option 3, Option 4, Correct Option, Explanation
    const rawData = xlsx.utils.sheet_to_json<any>(sheet);

    if (rawData.length === 0) {
      return NextResponse.json({ error: 'Excel file is empty' }, { status: 400 });
    }

    let importedCount = 0;

    for (const row of rawData) {
      const content = row['Content'] || row['Câu hỏi'];
      const type = row['Type'] || row['Loại'];
      const explanation = row['Explanation'] || row['Giải thích'];

      if (!content || !type) continue; // Skip invalid rows

      // 1. Insert Question
      const { data: questionData, error: questionError } = await supabaseAdmin
        .from('questions')
        .insert({
          quiz_id: quizId,
          content,
          type,
          explanation
        })
        .select()
        .single();

      if (questionError || !questionData) {
        console.error('Error inserting question:', questionError);
        continue; // Skip options if question fails
      }

      const questionId = questionData.id;
      const optionsToInsert = [];

      // 2. Prepare Options based on Type
      if (type === 'single_choice' || type === 'multiple_choice') {
        const correctAnswersStr = String(row['Correct Option'] || row['Đáp án đúng'] || '');
        // Multiple correct answers could be comma-separated e.g. "1,3" or exact text match depending on convention
        // For simplicity, let's assume 'Correct Option' contains the exact Option text that is correct, or comma separated for multiple.
        const correctAnswers = correctAnswersStr.split(',').map(s => s.trim().toLowerCase());

        for (let i = 1; i <= 4; i++) {
          const optKey = `Option ${i}`;
          const optKeyVN = `Đáp án ${i}`;
          const optionText = String(row[optKey] || row[optKeyVN] || '');

          if (optionText && optionText !== 'undefined') {
            const isCorrect = correctAnswers.includes(String(i)) || correctAnswers.includes(optionText.toLowerCase());
            optionsToInsert.push({
              question_id: questionId,
              option_text: optionText,
              is_correct: isCorrect
            });
          }
        }
      } else if (type === 'true_false') {
        const correctStr = String(row['Correct Option'] || row['Đáp án đúng'] || '').toLowerCase();
        optionsToInsert.push({ question_id: questionId, option_text: 'True', is_correct: correctStr === 'true' || correctStr === 'đúng' });
        optionsToInsert.push({ question_id: questionId, option_text: 'False', is_correct: correctStr === 'false' || correctStr === 'sai' });
      } else if (type === 'matching') {
        // For matching, let's assume 'Option X' is the Left Side, and 'Correct Option X' is the Right Side
        // As a simpler structure: 'Option 1' = "Apple|Quả táo", we split by pipe '|' where left is the text and right is the match.
        // We'll store the left side as option_text, and right side somehow (maybe in a different table or as JSON in option_text).
        // Let's store option_text as a JSON string for matching types.
        for (let i = 1; i <= 4; i++) {
          const optKey = `Option ${i}`;
          const optKeyVN = `Đáp án ${i}`;
          const pairText = String(row[optKey] || row[optKeyVN] || '');
          if (pairText && pairText.includes('|')) {
             optionsToInsert.push({
               question_id: questionId,
               option_text: pairText, // e.g. "A|1" where A is item, 1 is target
               is_correct: true // Always true for the correct pairs provided
             });
          }
        }
      }

      // Insert Options
      if (optionsToInsert.length > 0) {
        const { error: optionsError } = await supabaseAdmin
          .from('options')
          .insert(optionsToInsert);

        if (optionsError) {
          console.error('Error inserting options:', optionsError);
        } else {
           importedCount++;
        }
      }
    }

    return NextResponse.json({ success: true, imported: importedCount });
  } catch (error: any) {
    console.error('Import excel error:', error);
    return NextResponse.json(
      { error: 'Failed to process Excel file', details: error.message },
      { status: 500 }
    );
  }
}
