/PROG  C040PLRK
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Case 40 place rack";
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
   1:  ! Case 40: place in rack slot R[2] ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! R[2] = rack slot 1..3 ;
   5:  IF R[2:Param]<1,JMP LBL[80] ;
   6:  IF R[2:Param]>3,JMP LBL[80] ;
   7:  IF R[30:CBL sim gripper]=1,JMP LBL[5] ;
   8:  IF RI[1:Grip detected]=OFF,JMP LBL[81] ;
   9:  LBL[5] ;
  10:  UTOOL_NUM=1 ;
  11:  UFRAME_NUM=1 ;
  12:  PR[10:Work]=PR[2:Rack slot1] ;
  13:  R[7:Calc]=R[2:Param]-1 ;
  14:  R[7:Calc]=R[7:Calc]*R[11:Rack pitch] ;
  15:  PR[10,1]=R[7:Calc] ;
  16:  GO[3:Step]=1 ;
  17:  J PR[10:Work] 100% CNT50 Offset,PR[11:Rack above] ;
  18:  GO[3:Step]=2 ;
  19:  L PR[10:Work] 500mm/sec CNT20 Offset,PR[13:Approach] ;
  20:  L PR[10:Work] 100mm/sec FINE ;
  21:  GO[3:Step]=3 ;
  22:  CALL GRIPOPN ;
  23:  GO[3:Step]=4 ;
  24:  L PR[10:Work] 500mm/sec CNT50 Offset,PR[11:Rack above] ;
  25:  IF R[5:Grip status]=0,JMP LBL[82] ;
  26:  R[3:Result]=1 ;
  27:  END ;
  28:  LBL[80] ;
  29:  R[3:Result]=5 ;
  30:  END ;
  31:  LBL[81] ;
  32:  ! Nothing in the gripper ;
  33:  R[3:Result]=2 ;
  34:  END ;
  35:  LBL[82] ;
  36:  ! Gripper did not report open ;
  37:  R[3:Result]=2 ;
/POS
/END
