/PROG  C020PLST
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Case 20 place stand";
PROG_SIZE	= 0;
CREATE		= DATE 26-12-14  TIME 12:00:00;
MODIFIED	= DATE 26-12-14  TIME 12:00:00;
FILE_NAME	= ;
VERSION		= 0;
LINE_COUNT	= 0;
MEMORY_SIZE	= 0;
PROTECT		= READ_WRITE;
TCD:  STACK_SIZE	= 0,
      TASK_PRIORITY	= 50,
      TIME_SLICE	= 0,
      BUSY_LAMP_OFF	= 0,
      ABORT_REQUEST	= 0,
      PAUSE_REQUEST	= 0;
DEFAULT_GROUP	= 1,*,*,*,*;
CONTROL_CODE	= 00000000 00000000;
/APPL
/MN
   1:  ! Case 20: place on the stand ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  IF R[30:CBL sim gripper]=1,JMP LBL[5] ;
   5:  IF RI[1:Grip detected]=OFF,JMP LBL[81] ;
   6:  LBL[5] ;
   7:  UTOOL_NUM=1 ;
   8:  UFRAME_NUM=2 ;
   9:  PR[10:Work]=PR[3:Stand] ;
  10:  GO[3:Step]=1 ;
  11:  J PR[10:Work] 100% CNT50 Offset,PR[12:Stand above] ;
  12:  GO[3:Step]=2 ;
  13:  L PR[10:Work] 500mm/sec CNT20 Offset,PR[13:Approach] ;
  14:  L PR[10:Work] 100mm/sec FINE ;
  15:  GO[3:Step]=3 ;
  16:  CALL GRIPOPN ;
  17:  GO[3:Step]=4 ;
  18:  L PR[10:Work] 500mm/sec CNT50 Offset,PR[12:Stand above] ;
  19:  IF R[5:Grip status]=0,JMP LBL[82] ;
  20:  R[3:Result]=1 ;
  21:  END ;
  22:  LBL[81] ;
  23:  ! Nothing in the gripper ;
  24:  R[3:Result]=2 ;
  25:  END ;
  26:  LBL[82] ;
  27:  ! Gripper did not report open ;
  28:  R[3:Result]=2 ;
/POS
/END
