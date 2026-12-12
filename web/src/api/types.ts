export type Role = 'student' | 'instructor';
export type CourseStatus = 'draft' | 'published';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
}

export interface Course {
  id: string;
  title: string;
  description: string;
  capacity: number | null;
  status: CourseStatus;
  instructor: { id: string; name: string };
  enrolledCount: number;
  isEnrolled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CourseInput {
  title: string;
  description: string;
  capacity: number | null;
  status: CourseStatus;
}

export interface CoursePage {
  courses: Course[];
  page: number;
  pageSize: number;
  total: number;
}

export interface RosterEntry {
  studentId: string;
  name: string;
  email: string;
  enrolledAt: string;
}
