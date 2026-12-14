/PROG  C030PKST
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Case 30 pick stand";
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
   1:  ! Case 30: pick from the stand ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  IF RI[1:Grip detected]=ON,JMP LBL[81] ;
   5:  UTOOL_NUM=1 ;
   6:  UFRAME_NUM=2 ;
   7:  PR[10:Work]=PR[3:Stand] ;
   8:  GO[3:Step]=1 ;
   9:  J PR[10:Work] 100% CNT50 Offset,PR[12:Stand above] ;
  10:  GO[3:Step]=2 ;
  11:  CALL GRIPOPN ;
  12:  IF R[5:Grip status]=0,JMP LBL[83] ;
  13:  GO[3:Step]=3 ;
  14:  L PR[10:Work] 500mm/sec CNT20 Offset,PR[13:Approach] ;
  15:  L PR[10:Work] 100mm/sec FINE ;
  16:  GO[3:Step]=4 ;
  17:  CALL GRIPCLS ;
  18:  IF R[5:Grip status]=0,JMP LBL[82] ;
  19:  GO[3:Step]=5 ;
  20:  L PR[10:Work] 500mm/sec CNT50 Offset,PR[12:Stand above] ;
  21:  R[3:Result]=1 ;
  22:  END ;
  23:  LBL[81] ;
  24:  ! Already holding a part ;
  25:  R[3:Result]=3 ;
  26:  END ;
  27:  LBL[82] ;
  28:  ! No part detected: open, retract ;
  29:  CALL GRIPOPN ;
  30:  L PR[10:Work] 250mm/sec FINE Offset,PR[12:Stand above] ;
  31:  R[3:Result]=2 ;
  32:  END ;
  33:  LBL[83] ;
  34:  ! Gripper did not open ;
  35:  L PR[10:Work] 250mm/sec FINE Offset,PR[12:Stand above] ;
  36:  R[3:Result]=2 ;
/POS
/END
