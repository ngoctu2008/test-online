"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

export type QuestionType = 'single_choice' | 'multiple_choice' | 'true_false' | 'matching';

export interface Option {
  id: string;
  option_text: string;
  is_correct?: boolean; // Only needed after submission or for validation
}

export interface Question {
  id: string;
  content: string;
  type: QuestionType;
  options: Option[];
  explanation?: string;
}

interface QuizAppProps {
  questions: Question[];
  durationMinutes: number; // e.g. 30
}

// ---------------------------------------------------------------------------
// SORTABLE MATCHING ITEM (Right Side)
// ---------------------------------------------------------------------------
function SortableMatchItem({ id, text }: { id: string, text: string }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} className="p-3 bg-secondary rounded-md shadow-sm border cursor-grab">
      {text}
    </div>
  );
}

// ---------------------------------------------------------------------------
// MAIN QUIZ COMPONENT
// ---------------------------------------------------------------------------
export function QuizApp({ questions, durationMinutes }: QuizAppProps) {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [timeLeft, setTimeLeft] = useState(durationMinutes * 60);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [score, setScore] = useState(0);

  const question = questions[currentQuestionIndex];

  // Answer Handlers
  const handleSingleChoice = (optionId: string) => {
    if (isSubmitted) return;
    setAnswers(prev => ({ ...prev, [question.id]: optionId }));
  };

  const handleMultipleChoice = (optionId: string, checked: boolean) => {
    if (isSubmitted) return;
    setAnswers(prev => {
      const currentAns = prev[question.id] || [];
      if (checked) {
        return { ...prev, [question.id]: [...currentAns, optionId] };
      } else {
        return { ...prev, [question.id]: currentAns.filter((id: string) => id !== optionId) };
      }
    });
  };

  const handleSubmit = useCallback(() => {
    setIsSubmitted(true);
    let totalScore = 0;

    questions.forEach(q => {
      const ans = answers[q.id];
      if (!ans) return;

      if (q.type === 'single_choice' || q.type === 'true_false') {
        const selectedOption = q.options.find(o => o.id === ans);
        if (selectedOption?.is_correct) totalScore += 1;
      } else if (q.type === 'multiple_choice') {
        const correctOptions = q.options.filter(o => o.is_correct).map(o => o.id);
        const isCorrect = correctOptions.length === ans.length &&
                          correctOptions.every(id => ans.includes(id));
        if (isCorrect) totalScore += 1;
      } else if (q.type === 'matching') {
        // Evaluate matching
        // Left side ids align with right side ids if they are correct
        const matchData = ans;
        let isCorrect = true;
        for (let i = 0; i < matchData.lefts.length; i++) {
           if (matchData.lefts[i].id !== matchData.rights[i].id) {
             isCorrect = false;
             break;
           }
        }
        if (isCorrect) totalScore += 1;
      }
    });

    setScore(totalScore);
  }, [answers, questions]);

  // Timer logic
  useEffect(() => {
    if (timeLeft <= 0 || isSubmitted) return;
    const timerId = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerId);
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerId);
  }, [timeLeft, isSubmitted, handleSubmit]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };


  // Drag and Drop Logic for Matching
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Initialize matching items from options (split text by '|')
  // Example option_text: "Left Text|Right Text"
  // When component mounts or question changes, we set up the matching state.
  useEffect(() => {
    if (question && question.type === 'matching' && !answers[question.id] && !isSubmitted) {
      const initialMatches = question.options.map(opt => {
        const parts = opt.option_text.split('|');
        return {
          id: opt.id,
          left: parts[0],
          right: parts[1]
        };
      });
      // Shuffle right side initially
      const shuffled = [...initialMatches].sort(() => Math.random() - 0.5);

      // Use setTimeout to avoid synchronous state update during render loop
      setTimeout(() => {
        setAnswers(prev => ({
          ...prev,
          [question.id]: {
            lefts: initialMatches.map(m => ({ id: m.id, text: m.left })),
            rights: shuffled.map(m => ({ id: m.id, text: m.right }))
          }
        }));
      }, 0);
    }
  }, [question, answers, isSubmitted]);

  const handleDragEnd = (event: any) => {
    const { active, over } = event;
    if (active.id !== over.id) {
      setAnswers(prev => {
        const matchData = prev[question.id];
        const oldIndex = matchData.rights.findIndex((item: any) => item.id === active.id);
        const newIndex = matchData.rights.findIndex((item: any) => item.id === over.id);
        const newRights = arrayMove(matchData.rights, oldIndex, newIndex);
        return { ...prev, [question.id]: { ...matchData, rights: newRights } };
      });
    }
  };

  // Navigation
  const nextQuestion = () => {
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const prevQuestion = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  if (!question) return <div>Đang tải câu hỏi...</div>;

  return (
    <div className="max-w-3xl mx-auto p-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Câu hỏi {currentQuestionIndex + 1} / {questions.length}</CardTitle>
          <div className="text-xl font-bold text-red-500">
            {formatTime(timeLeft)}
          </div>
        </CardHeader>

        <CardContent>
          <div className="mb-6">
            <h3 className="text-lg font-medium mb-4">{question.content}</h3>

            {/* Single Choice & True/False */}
            {(question.type === 'single_choice' || question.type === 'true_false') && (
              <RadioGroup
                value={answers[question.id] || ""}
                onValueChange={handleSingleChoice}
                disabled={isSubmitted}
              >
                {question.options.map((opt) => (
                  <div key={opt.id} className="flex items-center space-x-2 p-2">
                    <RadioGroupItem value={opt.id} id={opt.id} />
                    <Label htmlFor={opt.id} className="cursor-pointer">
                      {opt.option_text}
                    </Label>
                    {isSubmitted && opt.is_correct && <span className="text-green-600 font-bold ml-2">(Đáp án đúng)</span>}
                  </div>
                ))}
              </RadioGroup>
            )}

            {/* Multiple Choice */}
            {question.type === 'multiple_choice' && (
              <div className="space-y-2">
                {question.options.map((opt) => {
                  const isChecked = (answers[question.id] || []).includes(opt.id);
                  return (
                    <div key={opt.id} className="flex items-center space-x-2 p-2">
                      <Checkbox
                        id={opt.id}
                        checked={isChecked}
                        onCheckedChange={(checked) => handleMultipleChoice(opt.id, checked as boolean)}
                        disabled={isSubmitted}
                      />
                      <Label htmlFor={opt.id} className="cursor-pointer">{opt.option_text}</Label>
                      {isSubmitted && opt.is_correct && <span className="text-green-600 font-bold ml-2">(Đáp án đúng)</span>}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Matching */}
            {question.type === 'matching' && answers[question.id] && (
              <div className="flex gap-4">
                {/* Left Side (Static) */}
                <div className="w-1/2 space-y-3">
                  <h4 className="font-semibold mb-2">Mục</h4>
                  {answers[question.id].lefts.map((item: any) => (
                    <div key={item.id} className="p-3 bg-muted rounded-md shadow-sm border">
                      {item.text}
                    </div>
                  ))}
                </div>

                {/* Right Side (Draggable) */}
                <div className="w-1/2 space-y-3">
                   <h4 className="font-semibold mb-2">Ghép với</h4>
                   {isSubmitted ? (
                     // Show static results if submitted
                     answers[question.id].rights.map((item: any, index: number) => {
                        const isCorrect = item.id === answers[question.id].lefts[index].id;
                        return (
                          <div key={item.id} className={`p-3 rounded-md shadow-sm border ${isCorrect ? 'bg-green-100' : 'bg-red-100'}`}>
                            {item.text}
                          </div>
                        )
                     })
                   ) : (
                     <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                       <SortableContext items={answers[question.id].rights} strategy={verticalListSortingStrategy}>
                         {answers[question.id].rights.map((item: any) => (
                           <SortableMatchItem key={item.id} id={item.id} text={item.text} />
                         ))}
                       </SortableContext>
                     </DndContext>
                   )}
                </div>
              </div>
            )}
          </div>

          {/* Explanation shown after submit */}
          {isSubmitted && question.explanation && (
            <div className="mt-6 p-4 bg-blue-50 text-blue-900 rounded-md">
              <h4 className="font-semibold">Giải thích:</h4>
              <p>{question.explanation}</p>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex justify-between border-t p-4">
           <Button variant="outline" onClick={prevQuestion} disabled={currentQuestionIndex === 0}>
             Câu trước
           </Button>

           {!isSubmitted ? (
             <Button onClick={handleSubmit} variant="destructive">
               Nộp bài
             </Button>
           ) : (
             <div className="font-bold text-lg">
               Điểm số: {score} / {questions.length}
             </div>
           )}

           <Button onClick={nextQuestion} disabled={currentQuestionIndex === questions.length - 1}>
             Câu tiếp theo
           </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
